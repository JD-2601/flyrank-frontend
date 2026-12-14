import type { AppMessage } from "@/lib/chat-types";
import type { PageMetaResult } from "@/lib/page-meta-types";

export type PageMetaPart = Extract<AppMessage["parts"][number], { type: "tool-getPageMeta" }>;

/**
 * One card per tool part. The four tool states are a state machine, and each state answers a
 * different question for the person looking at it:
 *
 *   input-streaming   "What is it about to do?"      skeleton lines, nothing to read yet
 *   input-available   "What is it doing, with what?" spinner + the address being fetched
 *   output-available  "What came back?"              a real report card (not JSON)
 *   output-error      "What went wrong?"             a designed error with a next step
 *
 * Extra state for a card whose run was cut short (Stop pressed, or page refreshed mid-call):
 *   interrupted       "Did it finish?"               a calm "stopped" note instead of a spinner forever
 *
 * All states share one min-height so the card morphs in place instead of jumping the layout.
 */
export default function ToolCard({ part, live }: { part: PageMetaPart; live: boolean }) {
  const unfinished = part.state === "input-streaming" || part.state === "input-available";
  const interrupted = unfinished && !live;
  const state = interrupted ? "interrupted" : part.state;

  return (
    // key on state: each state fades in over the last, inside a card of constant minimum height
    <section
      key={state}
      data-state={state}
      aria-label="Page meta check"
      className="tool-card my-1 min-h-[7.5rem] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg)]"
    >
      {interrupted ? (
        <Stopped url={urlOf(part)} />
      ) : part.state === "input-streaming" ? (
        <Preparing partialUrl={urlOf(part)} />
      ) : part.state === "input-available" ? (
        <Fetching url={urlOf(part)} />
      ) : part.state === "output-available" ? (
        <Report result={part.output as PageMetaResult} />
      ) : part.state === "output-error" ? (
        <Failed url={urlOf(part)} message={part.errorText} />
      ) : (
        <Fetching url={urlOf(part)} />
      )}
    </section>
  );
}

function urlOf(part: PageMetaPart): string {
  const input = part.input as { url?: unknown } | undefined;
  return typeof input?.url === "string" ? input.url : "";
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

function Header({ icon, title, detail }: { icon: React.ReactNode; title: string; detail?: string }) {
  return (
    <div className="flex items-center gap-2.5 px-3.5 pt-3">
      <span aria-hidden="true" className="flex h-5 w-5 items-center justify-center">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-sm font-semibold leading-5">{title}</p>
        {detail ? <p className="truncate text-xs text-[var(--muted)]">{detail}</p> : null}
      </div>
    </div>
  );
}

// 1. input-streaming: the model is still writing the tool's arguments.
function Preparing({ partialUrl }: { partialUrl: string }) {
  return (
    <div role="status" aria-label="Preparing a page check">
      <Header icon={<span className="dot" />} title="Preparing a page check" detail={partialUrl || "Deciding what to look up"} />
      <div className="space-y-2 px-3.5 pb-3.5 pt-3" aria-hidden="true">
        <div className="skeleton h-3 w-3/4 rounded" />
        <div className="skeleton h-3 w-1/2 rounded" />
        <div className="skeleton h-3 w-2/3 rounded" />
      </div>
    </div>
  );
}

// 2. input-available: the arguments are complete and the tool is running on the server.
function Fetching({ url }: { url: string }) {
  return (
    <div role="status" aria-label="Reading the page">
      <Header icon={<span className="spinner" />} title={`Reading ${hostOf(url) || "the page"}`} detail="Fetching the page and checking its meta tags" />
      <p className="mx-3.5 mb-3.5 mt-3 truncate rounded-md border border-[var(--border)] bg-white px-2.5 py-1.5 text-xs text-[var(--muted)]">
        {url}
      </p>
    </div>
  );
}

// 3. output-available: a real component, not a JSON dump.
function Report({ result }: { result: PageMetaResult }) {
  const allGood = result.passed === result.total;
  return (
    <div>
      <div className="flex items-start justify-between gap-3 px-3.5 pt-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold leading-5">{result.title ?? "No title found"}</p>
          <p className="truncate text-xs text-[var(--muted)]">{hostOf(result.finalUrl)}</p>
        </div>
        <p
          className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            allGood ? "bg-green-100 text-green-900" : "bg-amber-100 text-amber-900"
          }`}
        >
          {result.passed}/{result.total} passed
        </p>
      </div>

      <div
        role="img"
        aria-label={`${result.passed} of ${result.total} checks passed`}
        className="mx-3.5 mt-2.5 h-1.5 overflow-hidden rounded-full bg-black/10"
      >
        <div
          className={`h-full rounded-full ${allGood ? "bg-green-600" : "bg-amber-500"}`}
          style={{ width: `${(result.passed / result.total) * 100}%` }}
        />
      </div>

      <ul className="px-3.5 pb-3 pt-2.5 text-[13px] leading-5">
        {result.checks.map((check) => (
          <li key={check.id} className="flex items-baseline gap-2 py-0.5">
            <span aria-hidden="true" className={`w-4 shrink-0 font-bold ${check.ok ? "text-green-700" : "text-red-700"}`}>
              {check.ok ? "\u2713" : "\u2717"}
            </span>
            <span className="font-medium">{check.label}</span>
            <span className="sr-only">{check.ok ? "passed" : "failed"}:</span>
            <span className="min-w-0 truncate text-[var(--muted)]">{check.detail}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// 4. output-error: designed first. It says what happened, which address, and what to try next.
function Failed({ url, message }: { url: string; message: string }) {
  return (
    <div role="alert" className="border-red-300 bg-red-50 text-red-900">
      <div className="flex items-start gap-2.5 px-3.5 pb-3.5 pt-3">
        <span aria-hidden="true" className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-200 text-xs font-bold">
          !
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold leading-5">Could not read that page</p>
          <p className="mt-0.5 text-sm leading-5">{message}</p>
          {url ? <p className="mt-1.5 truncate text-xs opacity-80">{url}</p> : null}
          <p className="mt-1.5 text-xs">Try a public address that starts with https://, for example https://github.com.</p>
        </div>
      </div>
    </div>
  );
}

// Interrupted: Stop was pressed (or the page was refreshed) before the tool finished.
function Stopped({ url }: { url: string }) {
  return (
    <div>
      <Header
        icon={<span className="inline-block h-2.5 w-2.5 rounded-sm bg-[var(--muted)]" />}
        title="Stopped before the page was read"
        detail={url ? hostOf(url) : undefined}
      />
      <p className="px-3.5 pb-3.5 pt-3 text-xs text-[var(--muted)]">Send the address again to run the check.</p>
    </div>
  );
}
