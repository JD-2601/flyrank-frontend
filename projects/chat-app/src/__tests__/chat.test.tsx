// @vitest-environment jsdom
import "./setup-dom";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Chat from "@/components/Chat";

// The AI hook is mocked: tests control status/messages/error and never call a real API.
const h = vi.hoisted(() => ({
  state: { messages: [] as unknown[], status: "ready", error: undefined as Error | undefined },
  sendMessage: vi.fn(),
  regenerate: vi.fn(),
  stop: vi.fn(),
  setMessages: vi.fn(),
}));

vi.mock("@ai-sdk/react", () => ({
  useChat: () => ({
    messages: h.state.messages,
    status: h.state.status,
    error: h.state.error,
    sendMessage: h.sendMessage,
    regenerate: h.regenerate,
    stop: h.stop,
    setMessages: h.setMessages,
  }),
}));

const userMsg = { id: "u1", role: "user", parts: [{ type: "text", text: "hello there" }] };
const botMsg = (text: string) => ({ id: "a1", role: "assistant", parts: [{ type: "text", text }] });

beforeEach(() => {
  h.state.messages = [];
  h.state.status = "ready";
  h.state.error = undefined;
  h.sendMessage.mockClear();
  h.regenerate.mockClear();
  window.localStorage.clear();
  // The page asks /api/chat which model it is talking to. Never hit the network in tests.
  vi.stubGlobal("fetch", vi.fn(() => Promise.resolve({ json: () => Promise.resolve({ label: "Test model" }) })));
});

describe("Chat", () => {
  it("empty state offers example prompts, and clicking one sends it", async () => {
    render(<Chat />);
    await userEvent.click(screen.getByRole("button", { name: /Explain streaming in two sentences/ }));
    expect(h.sendMessage).toHaveBeenCalledWith({ text: "Explain streaming in two sentences." });
  });

  it("pending: shows a Thinking indicator and a Stop button instead of Send", () => {
    h.state.messages = [userMsg];
    h.state.status = "submitted";
    render(<Chat />);
    expect(screen.getByRole("status", { name: "Thinking" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /stop/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send" })).not.toBeInTheDocument();
  });

  it("streaming: shows the partial reply, no Thinking dots, and marks the log busy", () => {
    h.state.messages = [userMsg, botMsg("Streaming along nicely")];
    h.state.status = "streaming";
    render(<Chat />);
    expect(screen.getByText("Streaming along nicely")).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: "Thinking" })).not.toBeInTheDocument();
    expect(screen.getByRole("log", { name: "Conversation" })).toHaveAttribute("aria-busy", "true");
  });

  it("error: shows a specific message, and Try again retries once", async () => {
    h.state.messages = [userMsg];
    h.state.status = "error";
    h.state.error = new Error("Failed to fetch");
    render(<Chat />);
    expect(screen.getByRole("alert")).toHaveTextContent(/can't reach the server/i);
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(h.regenerate).toHaveBeenCalledTimes(1);
  });

  it("form: Send is disabled for empty or whitespace-only input, enabled for real text", async () => {
    render(<Chat />);
    const send = screen.getByRole("button", { name: "Send" });
    const box = screen.getByRole("textbox", { name: "Message" });
    expect(send).toBeDisabled();
    await userEvent.type(box, "   ");
    expect(send).toBeDisabled();
    await userEvent.type(box, "hi");
    expect(send).toBeEnabled();
  });

  it("form: pressing Enter sends the trimmed message and clears the box", async () => {
    render(<Chat />);
    const box = screen.getByRole("textbox", { name: "Message" });
    await userEvent.type(box, "  hello  {Enter}");
    expect(h.sendMessage).toHaveBeenCalledWith({ text: "hello" });
    expect(box).toHaveValue("");
  });
});