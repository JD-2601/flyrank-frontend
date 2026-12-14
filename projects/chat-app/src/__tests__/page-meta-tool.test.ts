import { describe, expect, it } from "vitest";
import { ToolError, assertPublicUrl, extractPageMeta, getPageMeta, toolErrorMessage } from "@/lib/page-meta-tool";

const GOOD_HTML = `<!doctype html><html lang="en"><head>
<title>FlyRank &amp; Friends: a good page title</title>
<meta name="description" content="A description that is long enough to pass the fifty character minimum easily.">
<meta property="og:title" content="OG title">
<meta property="og:image" content="/cover.png">
<link rel="canonical" href="/home">
</head><body></body></html>`;

describe("extractPageMeta", () => {
  it("reads title, description, Open Graph, canonical and lang, and resolves relative URLs", () => {
    const meta = extractPageMeta(GOOD_HTML, "https://example.com/x");
    expect(meta.title).toBe("FlyRank & Friends: a good page title");
    expect(meta.og.image).toBe("https://example.com/cover.png");
    expect(meta.canonical).toBe("https://example.com/home");
    expect(meta.lang).toBe("en");
    expect(meta.passed).toBe(6);
    expect(meta.total).toBe(6);
  });

  it("marks missing tags as failed instead of throwing", () => {
    const meta = extractPageMeta("<html><head></head></html>", "https://example.com");
    expect(meta.title).toBeNull();
    expect(meta.passed).toBe(0);
    expect(meta.checks.every((check) => !check.ok)).toBe(true);
  });

  it("fails length checks for a too-short title and ignores non-http images", () => {
    const meta = extractPageMeta(
      '<html lang="en"><head><title>Hi</title><meta property="og:image" content="javascript:alert(1)"></head></html>',
      "https://example.com",
    );
    expect(meta.checks.find((check) => check.id === "title")?.ok).toBe(false);
    expect(meta.og.image).toBeNull();
  });
});

describe("assertPublicUrl (address safety)", () => {
  it.each([
    "http://localhost:3000",
    "http://127.0.0.1",
    "http://10.0.0.5/admin",
    "http://192.168.1.1",
    "http://169.254.169.254/latest/meta-data",
    "http://[::1]/",
    "http://printer.local/",
  ])("blocks %s", async (url) => {
    await expect(assertPublicUrl(url)).rejects.toBeInstanceOf(ToolError);
    await expect(assertPublicUrl(url)).rejects.toThrow(/private|local|blocked/i);
  });

  it("rejects non-web schemes, credentials and junk input with a readable message", async () => {
    await expect(assertPublicUrl("ftp://example.com")).rejects.toThrow(/http/);
    await expect(assertPublicUrl("https://user:pw@example.com")).rejects.toThrow(/username/);
    await expect(assertPublicUrl("not a url")).rejects.toThrow(/valid address/);
  });
});

describe("getPageMeta.execute", () => {
  it("fails with a user-safe message for a blocked address (the designed error state)", async () => {
    await expect(getPageMeta.execute!({ url: "http://localhost:3000" }, {} as never)).rejects.toThrow(/blocked/);
  });
});

describe("toolErrorMessage", () => {
  it("shows ToolError text but hides unexpected errors", () => {
    expect(toolErrorMessage(new ToolError("Readable."))).toBe("Readable.");
    expect(toolErrorMessage(new Error("secret internals"))).toBe("Something went wrong while running the tool.");
  });
});
