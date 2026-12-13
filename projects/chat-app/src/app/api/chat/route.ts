import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import {
  MAX_HISTORY_MESSAGES,
  MAX_OUTPUT_TOKENS,
  MAX_USER_MESSAGE_CHARS,
  SYSTEM_PROMPT,
  getChatModel,
} from "@/lib/chat-config";

// Allow streaming responses up to 30 seconds.
export const maxDuration = 30;

// Lets the page show which model it is talking to (never exposes keys).
export async function GET() {
  const { provider, label } = getChatModel();
  return Response.json({ provider, label });
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Request body must be JSON." }, { status: 400 });
  }

  if (typeof body !== "object" || body === null || !("messages" in body) || !Array.isArray(body.messages)) {
    return Response.json({ error: "Expected { messages: [...] }." }, { status: 400 });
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

  const { model } = getChatModel();

  const result = streamText({
    model,
    instructions: SYSTEM_PROMPT,
    messages: await convertToModelMessages(messages),
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    // When the browser aborts (Stop button, closed tab), generation stops instead of running on.
    abortSignal: req.signal,
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}
