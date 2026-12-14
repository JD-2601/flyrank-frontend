/**
 * The getPageMeta tool (FE-07). SERVER ONLY: it makes network requests and must never be imported
 * by client code. The browser only ever sees the typed result (see page-meta-types.ts).
 *
 * Contract:
 *   name    getPageMeta
 *   input   { url: string }   a public http(s) address
 *   output  PageMetaResult    title, description, canonical, lang, Open Graph fields, and a
 *                             6-item checklist with a pass count
 *   errors  throws ToolError with a message that is safe to show to the user
 *           (bad address, private network, timeout, non-HTML, HTTP error)
 *
 * Safety: this fetches a URL chosen by a model, which can be steered by a user, so it refuses
 * private and local addresses (checked again on every redirect), allows only ports 80 and 443,
 * gives up after 6 seconds, and reads at most 256 KB.
 */
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { tool } from "ai";
import { z } from "zod";
import type { PageMetaCheck, PageMetaResult } from "@/lib/page-meta-types";

const TIMEOUT_MS = 6000;
const MAX_BYTES = 256 * 1024;
const MAX_REDIRECTS = 3;

/** An error whose message is written for the end user, so it may be shown in the UI. */
export class ToolError extends Error {}

/** Used as the stream's onError: show ToolError messages, hide anything unexpected. */
export function toolErrorMessage(error: unknown): string {
  return error instanceof ToolError ? error.message : "Something went wrong while running the tool.";
}

export const pageMetaInput = z.object({
  url: z.string().describe("Full public address of the page to inspect, for example https://example.com/about"),
});

// ---- Address safety ------------------------------------------------------------------------

const BLOCKED = "That address points to a private or local network, so it is blocked for safety. Try a public website.";

function isPrivateIPv4(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    a >= 224
  );
}

function isPrivateIPv6(ip: string): boolean {
  const v = ip.toLowerCase();
  if (v === "::" || v === "::1") return true;
  if (v.startsWith("::ffff:")) {
    const tail = v.slice(7);
    return isIP(tail) === 4 ? isPrivateIPv4(tail) : true; // hex-mapped form: refuse to be safe
  }
  return /^(fe[89ab]|f[cd])/.test(v); // link-local and unique-local
}

function isPrivateAddress(ip: string): boolean {
  return isIP(ip) === 4 ? isPrivateIPv4(ip) : isPrivateIPv6(ip);
}

export async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new ToolError("That is not a valid address. Use a full URL like https://example.com.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ToolError("Only http:// and https:// addresses are supported.");
  }
  if (url.username || url.password) {
    throw new ToolError("Addresses with a username or password are not allowed.");
  }

  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new ToolError(BLOCKED);
  }
  if (isIP(host)) {
    if (isPrivateAddress(host)) throw new ToolError(BLOCKED);
  } else {
    let addresses: { address: string }[];
    try {
      addresses = await lookup(host, { all: true });
    } catch {
      throw new ToolError("Could not find that site. Check the spelling of the address.");
    }
    if (addresses.some((entry) => isPrivateAddress(entry.address))) throw new ToolError(BLOCKED);
  }

  if (url.port && url.port !== "80" && url.port !== "443") {
    throw new ToolError("Only the standard web ports (80 and 443) are allowed.");
  }
  return url;
}

// ---- Fetching ------------------------------------------------------------------------------

async function fetchPage(startUrl: string, signal: AbortSignal, timeout: AbortSignal) {
  let current = startUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const url = await assertPublicUrl(current); // re-checked on every redirect
    let res: Response;
    try {
      res = await fetch(url, {
        redirect: "manual",
        signal,
        headers: { "User-Agent": "FlyRankMetaCheck/1.0", Accept: "text/html,application/xhtml+xml" },
      });
    } catch {
      if (timeout.aborted) throw new ToolError("The page took too long to answer (over 6 seconds).");
      throw new ToolError("Could not reach that site. It may be down or may block automated requests.");
    }
    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      await res.body?.cancel().catch(() => undefined);
      current = new URL(location, url).toString();
      continue;
    }
    return { res, finalUrl: url.toString() };
  }
  throw new ToolError("The address redirected too many times.");
}

async function readHead(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let html = "";
  let bytes = 0;
  try {
    while (bytes < MAX_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      html += decoder.decode(value, { stream: true });
      if (/<\/head>/i.test(html)) break; // everything we need is in <head>
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  return html;
}

// ---- Parsing (pure, unit-tested) -------------------------------------------------------------

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

function clean(text: string | undefined | null, max = 300): string | null {
  if (!text) return null;
  const value = decodeEntities(text).replace(/\s+/g, " ").trim();
  return value ? value.slice(0, max) : null;
}

function readAttributes(tag: string): Record<string, string> {
  const attributes: Record<string, string> = {};
  for (const match of tag.matchAll(/([a-zA-Z:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    attributes[match[1].toLowerCase()] = match[2] ?? match[3] ?? "";
  }
  return attributes;
}

function absoluteHttpUrl(value: string | null, base: string): string | null {
  if (!value) return null;
  try {
    const url = new URL(value, base);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function extractPageMeta(html: string, finalUrl: string): Omit<PageMetaResult, "requestedUrl" | "status"> {
  const metas: Record<string, string> = {};
  for (const tag of html.match(/<meta\s[^>]*>/gi) ?? []) {
    const attrs = readAttributes(tag);
    const key = (attrs.property ?? attrs.name ?? "").toLowerCase();
    if (key && attrs.content !== undefined && !(key in metas)) metas[key] = attrs.content;
  }

  const title = clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1], 200);
  const description = clean(metas["description"]);
  const lang = clean(html.match(/<html[^>]*\blang\s*=\s*["']([^"']+)["']/i)?.[1], 20);

  let canonical: string | null = null;
  for (const tag of html.match(/<link\s[^>]*>/gi) ?? []) {
    const attrs = readAttributes(tag);
    if (attrs.rel?.toLowerCase().split(/\s+/).includes("canonical")) {
      canonical = absoluteHttpUrl(attrs.href ?? null, finalUrl);
      break;
    }
  }

  const og = {
    title: clean(metas["og:title"]),
    description: clean(metas["og:description"]),
    image: absoluteHttpUrl(clean(metas["og:image"], 500), finalUrl),
  };

  const range = (value: string | null, min: number, max: number, unit: string) =>
    value ? `${value.length} characters (aim for ${min} to ${max})` : `Missing (${unit})`;
  const presence = (value: string | null) => (value ? "Set" : "Missing");

  const checks: PageMetaCheck[] = [
    {
      id: "title",
      label: "Title",
      ok: !!title && title.length >= 10 && title.length <= 60,
      detail: range(title, 10, 60, "needed in <title>"),
    },
    {
      id: "description",
      label: "Description",
      ok: !!description && description.length >= 50 && description.length <= 160,
      detail: range(description, 50, 160, "needed in meta description"),
    },
    { id: "og-title", label: "Open Graph title", ok: !!og.title, detail: presence(og.title) },
    { id: "og-image", label: "Open Graph image", ok: !!og.image, detail: presence(og.image) },
    { id: "canonical", label: "Canonical link", ok: !!canonical, detail: presence(canonical) },
    { id: "lang", label: "Page language", ok: !!lang, detail: lang ? `Set (${lang})` : "Missing" },
  ];

  return {
    finalUrl,
    title,
    description,
    canonical,
    lang,
    og,
    checks,
    passed: checks.filter((check) => check.ok).length,
    total: checks.length,
  };
}

// ---- The tool ------------------------------------------------------------------------------

export const getPageMeta = tool({
  description:
    "Fetch a public web page and report its meta tags (title, description, canonical, Open Graph) with a short checklist. " +
    "Use it whenever the user gives a web address or asks about a page's meta tags. Never guess a page's tags.",
  inputSchema: pageMetaInput,
  execute: async ({ url }, options): Promise<PageMetaResult> => {
    const timeout = AbortSignal.timeout(TIMEOUT_MS);
    const signal = options?.abortSignal ? AbortSignal.any([options.abortSignal, timeout]) : timeout;

    const { res, finalUrl } = await fetchPage(url, signal, timeout);
    if (!res.ok) {
      await res.body?.cancel().catch(() => undefined);
      throw new ToolError(`The site answered with HTTP ${res.status}, so there is nothing to inspect.`);
    }
    if (!/html/i.test(res.headers.get("content-type") ?? "")) {
      await res.body?.cancel().catch(() => undefined);
      throw new ToolError("That address is not a web page (it did not return HTML).");
    }

    const html = await readHead(res);
    return { requestedUrl: url, status: res.status, ...extractPageMeta(html, finalUrl) };
  },
});
