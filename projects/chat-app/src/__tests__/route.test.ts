import { beforeEach, describe, expect, it } from "vitest";
import { GET, POST } from "@/app/api/chat/route";

// No keys set, so the route uses the built-in demo model (the same pipeline as a real model).
beforeEach(() => {
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
});

function userMessage(text: string) {
  return { id: "u1", role: "user", parts: [{ type: "text", text }] };
}

function post(body: unknown, signal?: AbortSignal) {
  return POST(
    new Request("http://localhost/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
      signal,
    }),
  );
}

describe("POST /api/chat", () => {
  it("streams the reply in many chunks spread over time, not as one block", async () => {
    const res = await post({ messages: [userMessage("hi")] });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");

    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    const arrivals: number[] = [];
    let raw = "";
    const start = Date.now();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      arrivals.push(Date.now() - start);
      raw += decoder.decode(value);
    }

    expect(arrivals.length).toBeGreaterThan(10); // many pieces
    expect(arrivals[arrivals.length - 1] - arrivals[0]).toBeGreaterThan(500); // over real time
    // The reply is split into word-sized deltas, so join them before checking the text.
    const text = raw
      .split("\n")
      .filter((line) => line.startsWith("data: {"))
      .map((line) => JSON.parse(line.slice(6)) as { type: string; delta?: string })
      .filter((event) => event.type === "text-delta")
      .map((event) => event.delta ?? "")
      .join("");
    expect(text).toContain('You said: "hi"');
  });

  it("stops generating when the client aborts mid-stream (Stop button)", async () => {
    const controller = new AbortController();
    const res = await post({ messages: [userMessage("hi")] }, controller.signal);
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();

    let received = "";
    while (!received.includes("text-delta")) {
      const { done, value } = await reader.read();
      if (done) break;
      received += decoder.decode(value);
    }
    controller.abort();

    const abortedAt = Date.now();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        received += decoder.decode(value);
      }
    } catch {
      // An aborted stream may end with an error. That is a stop, not a failure.
    }
    expect(Date.now() - abortedAt).toBeLessThan(1500); // a full reply takes about 4 seconds
    expect(received).not.toContain("Try the"); // the end of the reply never arrived
  });

  it("rejects bad requests with 400", async () => {
    expect((await post("not json")).status).toBe(400);
    expect((await post({ nope: true })).status).toBe(400);
    expect((await post({ messages: [{ id: "a", role: "assistant", parts: [{ type: "text", text: "x" }] }] })).status).toBe(400);
    expect((await post({ messages: [userMessage("x".repeat(2001))] })).status).toBe(400);
  });
});

describe("GET /api/chat", () => {
  it("reports the demo model when no key is set", async () => {
    const body = await (await GET()).json();
    expect(body.provider).toBe("demo");
  });

  it("never returns the API key, even when one is set", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-SECRET-test-value";
    const res = await GET();
    const raw = await res.text();
    expect(raw).not.toContain("SECRET");
    expect(Object.keys(JSON.parse(raw)).sort()).toEqual(["label", "provider"]);
    expect(JSON.parse(raw).provider).toBe("claude");
  });
});

// ---- FE-07: tool calls through the same route (demo model makes a real tool call) ------------
async function readEvents(res: Response) {
  const raw = await res.text();
  return raw
    .split("\n")
    .filter((line) => line.startsWith("data: {"))
    .map((line) => JSON.parse(line.slice(6)) as { type: string; errorText?: string; toolName?: string; delta?: string });
}

describe("POST /api/chat with a tool call", () => {
  it("streams every tool state in order, then ends in a designed error for a blocked address", async () => {
    const res = await post({ messages: [userMessage("Check the meta tags on http://localhost:3000")] });
    expect(res.status).toBe(200);
    const events = await readEvents(res);
    const types = events.map((event) => event.type);

    const order = ["tool-input-start", "tool-input-delta", "tool-input-available", "tool-output-error"];
    let cursor = -1;
    for (const type of order) {
      const index = types.indexOf(type, cursor + 1);
      expect(index, `expected ${type} after position ${cursor}`).toBeGreaterThan(cursor);
      cursor = index;
    }
    expect(events.find((event) => event.type === "tool-output-error")?.errorText).toMatch(/blocked/i);

    // After the failed tool the model still writes a plain-language follow-up: no crash.
    const text = events
      .filter((event) => event.type === "text-delta")
      .map((event) => event.delta ?? "")
      .join("");
    expect(text).toMatch(/could not read that page/i);
  });

  it("accepts a conversation whose earlier tool call was cut off (Stop pressed mid-tool)", async () => {
    const stuck = {
      id: "a1",
      role: "assistant",
      parts: [
        {
          type: "tool-getPageMeta",
          toolCallId: "call-1",
          state: "input-available",
          input: { url: "https://example.com" },
        },
      ],
    };
    const res = await post({ messages: [userMessage("first"), stuck, { ...userMessage("hello again"), id: "u2" }] });
    expect(res.status).toBe(200);
    const events = await readEvents(res);
    expect(events.some((event) => event.type === "text-delta")).toBe(true);
  });
});
