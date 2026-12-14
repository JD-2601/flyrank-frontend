# Streaming chat (FE-06, FE-07)

A small streaming chat built with Next.js and the Vercel AI SDK. Tokens stream in as they are
written, generation can be stopped mid-stream, the conversation survives a refresh, and the model
can call a server-side tool whose lifecycle is rendered as designed UI.

## Which model does it use?

The model is chosen in one place, `src/lib/chat-config.ts`, by whichever key is set on the server:

| Server env var | Model |
| --- | --- |
| `ANTHROPIC_API_KEY` | Claude |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Gemini |
| neither | Built-in demo model |

The live preview may be running on the **demo model**. It streams a canned reply and, when your
message contains a web address, makes a real `getPageMeta` tool call (the tool itself runs for real
on the server). Setting `ANTHROPIC_API_KEY` switches the whole app to Claude with no code change.
The page header always shows which model is answering. Keys are read on the server only.

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # route, streaming, stop, and tool tests
```

## Tool contract: `getPageMeta`

Defined in `src/lib/page-meta-tool.ts` (server only). Registered in `src/lib/chat-config.ts` and
called from `src/app/api/chat/route.ts`.

**Input** (Zod schema)

```ts
z.object({
  url: z.string() // full public address, for example https://example.com/about
})
```

**Output** (`PageMetaResult`, in `src/lib/page-meta-types.ts`)

```ts
{
  requestedUrl: string; finalUrl: string; status: number;
  title: string | null; description: string | null;
  canonical: string | null; lang: string | null;
  og: { title: string | null; description: string | null; image: string | null };
  checks: { id: string; label: string; ok: boolean; detail: string }[]; // 6 checks
  passed: number; total: number;
}
```

**Errors.** The tool throws a `ToolError` with a message written for the user. Only `ToolError`
messages reach the browser; anything unexpected becomes a generic message. Cases: invalid address,
private or local address, non-HTTP scheme, DNS failure, timeout (6 s), HTTP error status, and a
response that is not HTML.

**Safety.** The model chooses the address, so the tool refuses private and local addresses (checked
again on every redirect), allows only ports 80 and 443, follows at most 3 redirects, and reads at
most 256 KB. One known gap: the address is checked by a DNS lookup before the request, so a hostile
DNS server could in theory answer differently on the second lookup. Acceptable for a demo, not for
a service that fetches on behalf of strangers.

## How the tool shows up in the UI

`src/components/ToolCard.tsx` renders one card per tool part. Each state answers a different
question for the person looking at it:

| Tool part state | Question it answers | What you see |
| --- | --- | --- |
| `input-streaming` | What is it about to do? | Skeleton lines and the partial address |
| `input-available` | What is it doing, with what? | Spinner and the address being fetched |
| `output-available` | What came back? | A report card with a pass count and a checklist |
| `output-error` | What went wrong? | A designed error with the reason and a next step |

A fifth case covers a run cut short by Stop or a refresh: the card says it stopped instead of
spinning forever. On the server, the cut-off call is dropped before the next request so sending
another message still works.

All states share one minimum height and crossfade over 200 ms, and motion is off under
`prefers-reduced-motion`.

To try it: use the two suggestion chips (one succeeds, one is blocked on purpose), or send any
message that contains a web address.

## Project layout

```
src/app/api/chat/route.ts     streaming route handler (tools, step limit, error mapping)
src/lib/chat-config.ts        model choice, system prompt, tool registry, demo model
src/lib/page-meta-tool.ts     the getPageMeta tool (server only)
src/lib/page-meta-types.ts    shared result types (safe for the browser)
src/components/Chat.tsx       chat UI, auto-scroll, stop, persistence
src/components/ToolCard.tsx   the tool lifecycle UI
```
