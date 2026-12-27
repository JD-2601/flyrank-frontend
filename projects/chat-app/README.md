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

## Live demo and screenshot

https://flyrank-frontend-chat-app.vercel.app

![Reply streaming with the Stop button](docs/chat.png)

## Run from a fresh clone

Needs Node.js 20.9 or newer.

```bash
git clone https://github.com/JD-2601/flyrank-frontend.git
cd flyrank-frontend/projects/chat-app
npm install
npm run dev
```

## Environment variables

All are optional. Put them in `.env.local` and never commit that file.

| Name | Purpose |
| --- | --- |
| `ANTHROPIC_API_KEY` | Use Claude |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Use Gemini if there is no Anthropic key |
| `CLAUDE_MODEL` | Override the Claude model |
| `GEMINI_MODEL` | Override the Gemini model |

The live site uses Gemini (gemini-3.5-flash-lite).

## Abuse limits

- 20 messages a minute per IP address. It is kept in memory per server instance, so it is best effort only.
- 2000 characters per message, the last 20 messages sent to the model, 600 output tokens, 3 steps.
- Requests with over 60,000 characters of history are refused.
- `maxDuration` is 30 seconds.

## Decisions

- One config file picks the model, so adding a key needs no code change.
- The demo model keeps the site usable at zero cost.
- The conversation is saved in the browser, so there is no database.

## Browser check

Chrome, Edge and Safari on iPhone worked. Firefox and desktop Safari were not tested.

## How AI tools built this

AI wrote most of the code. I ran it, tested it and fixed problems with its help.

- Claude wrote the accessibility fixes (main landmark, focus after Stop) and the rate limit and size cap.
- I tried the live app by hand, ran Lighthouse and did a keyboard-only test.
- Not checked by hand: triggering the rate limit on the live site.

## Capstone: meta tag checker chat (FL-09)

This chat app was adopted as my capstone at the end of the track. It is for people shipping their own sites who want a quick meta tag check before sharing a link.

### Usage
Send: `Check the meta tags on https://github.com`

### Architecture
```mermaid
flowchart LR
  Browser --> Route[/api/chat: limits/]
  Route --> Model[Model or demo model]
  Model --> Tool[getPageMeta]
  Tool --> Site[Public web page]
  Tool --> Card[Result card in browser]
```

### Eval results (live site, 27 December 2026)
| Input | Expected | Result |
| --- | --- | --- |
| My portfolio | Report card | Pass: 5/6, canonical link missing |
| github.com | Report card | Pass: 4/6, title and description too long |
| localhost:3000 | Blocked | Pass |
| An image file | Rejected as not HTML | Pass |
| A domain that does not exist | Site not found | Pass |

This is the only recorded eval of this capstone. There is no earlier version to compare with.

### Limitations
- AI advice can be wrong, and the free tier has usage limits. Google may use free tier prompts.
- It only reads the HTML the server returns, so tags added later by JavaScript are missed.
- The length ranges are simple rules of thumb.
- The rate limit is kept per server instance.
