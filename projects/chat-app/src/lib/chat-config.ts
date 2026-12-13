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

// ---- Prompt -------------------------------------------------------------------------------
// Short on purpose. Tone matches the portfolio voice: blunt, no overselling.
export const SYSTEM_PROMPT = [
  "You are a concise assistant inside a small demo chat app built by a frontend intern.",
  "Answer plainly and briefly. No filler, no hype, no flattery.",
  "If you are not sure, say so instead of guessing.",
  "Use short paragraphs. Use a fenced code block only when you show code.",
].join(" ");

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
// Streams a canned reply word by word through the same pipeline as a real model, so streaming,
// stop, and error handling behave the same. It echoes the last user message so it feels alive.

function createDemoModel(): LanguageModel {
  return new MockLanguageModelV4({
    doStream: async (options) => {
      const reply = buildDemoReply(lastUserText(options.prompt));
      const words = reply.split(/(?<=\s)/); // keep the trailing space on each word
      return {
        stream: simulateReadableStream({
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
              usage: {
                inputTokens: { total: 0, noCache: 0, cacheRead: undefined, cacheWrite: undefined },
                outputTokens: { total: words.length, text: words.length, reasoning: undefined },
              },
            },
          ],
        }),
      };
    },
  });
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
