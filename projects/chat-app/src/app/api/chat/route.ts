import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  stepCountIs,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import {
  MAX_HISTORY_MESSAGES,
  MAX_OUTPUT_TOKENS,
  MAX_STEPS,
  MAX_USER_MESSAGE_CHARS,
  SYSTEM_PROMPT,
  TOOLS,
  getChatModel,
} from "@/lib/chat-config";
import { ToolError } from "@/lib/page-meta-tool";

// Allow streaming responses up to 30 seconds.
export const maxDuration = 30;

// Lets the page show which model it is talking to (never exposes keys).
export async function GET() {
  const { provider, label } = getChatModel();
  return Response.json({ provider, label });
}

// Best-effort limit: 20 messages a minute per visitor, counted separately on each server instance.
const hits = new Map<string, number[]>();
function tooMany(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((time) => now - time < 60_000);
  recent.push(now);
  if (hits.size > 1000) hits.clear();
  hits.set(ip, recent);
  return recent.length > 20;
}

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  if (tooMany(ip)) {
    return Response.json({ error: "Rate limit reached. Try again in a minute." }, { status: 429, headers: { "Retry-After": "60" } });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Request body must be JSON." }, { status: 400 });
  }

  if (typeof body !== "object" || body === null || !("messages" in body) || !Array.isArray(body.messages)) {
    return Response.json({ error: "Expected { messages: [...] }." }, { status: 400 });
  }

  if (JSON.stringify(body.messages).length > 60_000) {
    return Response.json({ error: "Conversation is too long. Press Clear to start again." }, { status: 413 });
  }

  // Keep cost bounded: only the recent history goes to the model.
  const messages = (body.messages as UIMessage[]).slice(-MAX_HISTORY_MESSAGES);
  const last = messages[messages.length - 1];
  if (!last || last.role !== "user") {
    return Response.json({ error: "The last message must be from the user." }, { status: 400 });
  }
  const lastText = last.parts.map((part) => (part.type === "text" ? part.text : "")).join("");
  if (lastText.length > MAX_USER_MESSAGE_CHARS) {
    return Response.json({ error: `Message is too long (max ${MAX_USER_MESSAGE_CHARS} characters).` }, { status: 400 });
  }

  // Sabotage switch (FE-08): simulate a rate limit. Demo model only.
  if (lastText.startsWith("/fail-429") && getChatModel().provider === "demo") {
    return Response.json(
      { error: "Rate limit reached. Try again in a minute." },
      { status: 429, headers: { "Retry-After": "60" } },
    );
  }

  const { model } = getChatModel();

  const result = streamText({
    model,
    instructions: SYSTEM_PROMPT,
    // A tool call that was cut off (Stop pressed mid-tool, tab closed) has no result. Drop it so the
    // next message still works instead of the provider rejecting a dangling call.
    messages: await convertToModelMessages(messages, { tools: TOOLS, ignoreIncompleteToolCalls: true }),
    tools: TOOLS,
    stopWhen: stepCountIs(MAX_STEPS),
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    // When the browser aborts (Stop button, closed tab), generation stops instead of running on.
    abortSignal: req.signal,
  });

  return createUIMessageStreamResponse({
    // Without onError the SDK hides every error behind a generic message. ToolError messages are
    // written for users, so they pass through; anything unexpected stays generic.
    stream: toUIMessageStream({
      stream: result.stream,
      onError: (error) => (error instanceof ToolError ? error.message : "The reply was interrupted. Please try again."),
    }),
  });
}