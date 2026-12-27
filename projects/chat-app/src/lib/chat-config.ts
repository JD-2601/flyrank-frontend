/**
 * Chat model + system prompt. This is the ONLY file that knows which AI model is used.
 * The route handler (src/app/api/chat/route.ts) and FE-07 should import from here.
 *
 * Model selection, in order of preference (first key found wins):
 *   1. ANTHROPIC_API_KEY             -> Claude (Haiku: fast and cheap, good for chat)
 *   2. GOOGLE_GENERATIVE_AI_API_KEY  -> Gemini (has a free tier, no card needed)
 *   3. neither                       -> built-in demo model that streams a canned reply,
 *                                       so the app always works and costs nothing.
 *
 * Keys are read from process.env on the SERVER only. Nothing here is imported by client code,
 * and none of these variables start with NEXT_PUBLIC_, so they are never sent to the browser.
 */
import { anthropic } from "@ai-sdk/anthropic";
import { google } from "@ai-sdk/google";
import { simulateReadableStream, type LanguageModel } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { getPageMeta } from "@/lib/page-meta-tool";
import type { PageMetaResult } from "@/lib/page-meta-types";

// ---- Prompt -------------------------------------------------------------------------------
// Short on purpose. Tone matches the portfolio voice: blunt, no overselling.
export const SYSTEM_PROMPT = [
  "You are a concise assistant inside a small demo chat app built by a frontend intern.",
  "Answer plainly and briefly. No filler, no hype, no flattery.",
  "If you are not sure, say so instead of guessing.",
  "Use short paragraphs. Use a fenced code block only when you show code.",
  "When the user gives a web address or asks about a page's meta tags, call the getPageMeta tool and base your answer only on its result.",
  "If a title or description check fails, write one replacement for each, based only on the page's current text. Keep titles 10 to 60 characters and descriptions 50 to 160. For other failed checks, show the exact HTML tag to add.",
  "If the tool fails, say what went wrong in one sentence. Do not guess the page's tags.",
].join(" ");

// ---- Tools -----------------------------------------------------------------------------------
// Every tool the route may call. Add new tools here so the route handler never changes.
export const TOOLS = { getPageMeta };
export const MAX_STEPS = 3; // model call, tool run, model summary

// ---- Limits (a public preview can be abused, so cap cost per request) -----------------------
export const MAX_OUTPUT_TOKENS = 600;
export const MAX_HISTORY_MESSAGES = 20;
export const MAX_USER_MESSAGE_CHARS = 2000;

// ---- Model ids (override with env vars without touching code) -------------------------------
const CLAUDE_MODEL = process.env.CLAUDE_MODEL ?? "claude-haiku-5-5";
const GEMINI_MODEL = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";

export type ChatProvider = "claude" | "gemini" | "demo";

export type ChatModel = {
  model: LanguageModel;
  provider: ChatProvider;
  label: string;
};

export function getChatModel(): ChatModel {
  if (process.env.ANTHROPIC_API_KEY) {
    return { model: anthropic(CLAUDE_MODEL), provider: "claude", label: `Claude (${CLAUDE_MODEL})` };
  }
  if (process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    return { model: google(GEMINI_MODEL), provider: "gemini", label: `Gemini (${GEMINI_MODEL})` };
  }
  return { model: createDemoModel(), provider: "demo", label: "Demo model (no API key set)" };
}

// ---- Demo model ----------------------------------------------------------------------------
// Streams through the same pipeline as a real model, so streaming, stop, tool calls and errors
// behave the same. If the user's message contains a web address it makes a REAL getPageMeta tool
// call (the tool runs for real on the server); after the tool result it writes a short summary.
// Anything else gets a canned reply that echoes the message.

const ZERO_USAGE = (tokens: number) => ({
  inputTokens: { total: 0, noCache: 0, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: tokens, text: tokens, reasoning: undefined },
});

function createDemoModel(): LanguageModel {
  return new MockLanguageModelV4({
    doStream: async (options) => {
      const text = lastUserText(options.prompt);
      // Sabotage switches (FE-08): type these in the chat to trigger a failure on purpose.
      if (text.startsWith("/fail-start")) throw new Error("Demo failure: model unavailable");
      if (text.startsWith("/fail-mid")) return { stream: failMidStream() };

      const toolResult = pendingToolResult(options.prompt);
      if (toolResult) return { stream: textStream(describeToolResult(toolResult)) };
      const url = findUrl(text);
      if (url) return { stream: toolCallStream(url) };
      return { stream: textStream(buildDemoReply(text)) };
    },
  });
}

// Streams a few words, then the connection "drops".
function failMidStream() {
  return simulateReadableStream({
    initialDelayInMs: 600,
    chunkDelayInMs: 120,
    chunks: [
      { type: "text-start" as const, id: "demo-fail" },
      { type: "text-delta" as const, id: "demo-fail", delta: "Streaming along nicely, then " },
      { type: "text-delta" as const, id: "demo-fail", delta: "the connection " },
      { type: "error" as const, error: new Error("Demo failure: connection dropped mid-stream") },
    ],
  });
}

function textStream(reply: string) {
  const words = reply.split(/(?<=\s)/); // keep the trailing space on each word
  return simulateReadableStream({
    initialDelayInMs: 900, // long enough to see the thinking indicator
    chunkDelayInMs: 45,
    chunks: [
      { type: "text-start" as const, id: "demo-1" },
      ...words.map((delta) => ({ type: "text-delta" as const, id: "demo-1", delta })),
      { type: "text-end" as const, id: "demo-1" },
      {
        type: "finish" as const,
        finishReason: { unified: "stop" as const, raw: undefined },
        logprobs: undefined,
        usage: ZERO_USAGE(words.length),
      },
    ],
  });
}

// The tool input arrives in small pieces, slowly enough that the "input streaming" state is visible.
function toolCallStream(url: string) {
  const id = `demo-call-${Date.now()}`;
  const input = JSON.stringify({ url });
  const pieces = input.match(/.{1,6}/g) ?? [input];
  return simulateReadableStream({
    initialDelayInMs: 600,
    chunkDelayInMs: 160,
    chunks: [
      { type: "tool-input-start" as const, id, toolName: "getPageMeta" },
      ...pieces.map((delta) => ({ type: "tool-input-delta" as const, id, delta })),
      { type: "tool-input-end" as const, id },
      { type: "tool-call" as const, toolCallId: id, toolName: "getPageMeta", input },
      {
        type: "finish" as const,
        finishReason: { unified: "tool-calls" as const, raw: undefined },
        logprobs: undefined,
        usage: ZERO_USAGE(pieces.length),
      },
    ],
  });
}

function findUrl(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s"'<>)]+/i);
  return match ? match[0].replace(/[.,;:!?]+$/, "") : null;
}

type ToolOutput = { type?: string; value?: unknown };

// The tool result is in the prompt only when the last message is the tool message: that means the
// tool just ran and the model is being called again to write its answer.
function pendingToolResult(prompt: ReadonlyArray<{ role: string; content: unknown }>): ToolOutput | null {
  const last = prompt[prompt.length - 1];
  if (!last || last.role !== "tool" || !Array.isArray(last.content)) return null;
  for (const part of last.content as Array<{ type?: string; output?: ToolOutput }>) {
    if (part?.type === "tool-result" && part.output) return part.output;
  }
  return null;
}

function describeToolResult(output: ToolOutput): string {
  if (output.type !== "json" || typeof output.value !== "object" || output.value === null) {
    return `I could not read that page. ${typeof output.value === "string" ? output.value : "The tool reported an error."}`;
  }
  const result = output.value as PageMetaResult;
  const failing = result.checks.filter((check) => !check.ok).map((check) => check.label.toLowerCase());
  return [
    `I read ${result.title ? `"${result.title}"` : "the page"} and ran ${result.total} meta checks. ${result.passed} passed.`,
    failing.length ? `Needs work: ${failing.join(", ")}.` : "Nothing needs fixing.",
    "",
    "This summary is written by the built-in demo model from the tool result. A real model would write its own.",
  ].join("\n");
}

function lastUserText(prompt: ReadonlyArray<{ role: string; content: unknown }>): string {
  for (let i = prompt.length - 1; i >= 0; i--) {
    const message = prompt[i];
    if (message.role !== "user" || !Array.isArray(message.content)) continue;
    const text = message.content
      .map((part: unknown) =>
        typeof part === "object" && part !== null && "type" in part && part.type === "text" && "text" in part
          ? String(part.text)
          : "",
      )
      .join(" ")
      .trim();
    if (text) return text;
  }
  return "";
}

function buildDemoReply(userText: string): string {
  const quoted = userText.length > 120 ? `${userText.slice(0, 120)}...` : userText;
  return [
    `You said: "${quoted}".`,
    "",
    "This is the built-in demo model. No API key is set on the server, so I am streaming a canned reply, one word at a time, through the same pipeline a real model uses.",
    "",
    "To get real answers, set an API key on the server. Here is what a streaming route looks like:",
    "",
    "```ts",
    "const result = streamText({",
    "  model: getChatModel().model,",
    "  messages: await convertToModelMessages(messages),",
    "});",
    "```",
    "",
    "Try the **Stop** button while I am typing, then send another message.",
  ].join("\n");
}
