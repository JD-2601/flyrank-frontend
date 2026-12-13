"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import RichText from "@/components/RichText";
import { isNearBottom } from "@/lib/scroll";

const STORAGE_KEY = "flyrank-chat-v1";
const SUGGESTIONS = [
  "Explain streaming in two sentences.",
  "Write a tiny TypeScript debounce function.",
  "What should I check before shipping a chat UI?",
];

function loadSavedMessages(): UIMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const saved: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(saved) ? (saved as UIMessage[]) : [];
  } catch {
    return []; // corrupt or blocked storage: start fresh
  }
}

function textOf(message: UIMessage): string {
  return message.parts.map((part) => (part.type === "text" ? part.text : "")).join("");
}

export default function Chat() {
  // This component only renders in the browser (see ChatClient), so reading storage here is safe.
  const [initialMessages] = useState<UIMessage[]>(loadSavedMessages);
  const { messages, sendMessage, status, stop, regenerate, setMessages } = useChat<UIMessage>({
    messages: initialMessages,
    transport: new DefaultChatTransport({ api: "/api/chat" }),
  });

  const [input, setInput] = useState("");
  const [modelLabel, setModelLabel] = useState("");
  const [showJump, setShowJump] = useState(false);

  const scrollerRef = useRef<HTMLDivElement>(null);
  const pinnedRef = useRef(true); // true = follow new tokens to the bottom
  const lastTopRef = useRef(0);

  const busy = status === "submitted" || status === "streaming";

  // ---- Persist the conversation so a refresh is not a data loss event ------------------------
  // Save only when a turn is finished. A stopped message is saved as the partial text it had.
  useEffect(() => {
    if (status !== "ready") return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    } catch {
      // Storage full or blocked: the chat still works, it just will not survive a refresh.
    }
  }, [messages, status]);

  // Tell the reviewer which model they are talking to.
  useEffect(() => {
    fetch("/api/chat")
      .then((res) => res.json() as Promise<{ label?: string }>)
      .then((data) => setModelLabel(data.label ?? ""))
      .catch(() => setModelLabel(""));
  }, []);

  // ---- Auto-scroll: follow tokens only while the user is already at the bottom ---------------
  const scrollToBottom = useCallback(() => {
    const el = scrollerRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  useLayoutEffect(() => {
    if (pinnedRef.current) scrollToBottom();
  }, [messages, status, scrollToBottom]);

  const onScroll = () => {
    const el = scrollerRef.current;
    if (!el) return;
    if (el.scrollTop < lastTopRef.current - 1) {
      pinnedRef.current = false; // scrolled up: let go immediately
    } else if (isNearBottom(el)) {
      pinnedRef.current = true; // back at the bottom: follow again
    }
    lastTopRef.current = el.scrollTop;
    setShowJump(!isNearBottom(el));
  };

  const jumpToLatest = () => {
    pinnedRef.current = true;
    setShowJump(false);
    scrollToBottom();
  };

  // ---- Sending -------------------------------------------------------------------------------
  const send = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    pinnedRef.current = true;
    setShowJump(false);
    void sendMessage({ text: trimmed });
    setInput("");
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send(input);
    }
  };

  const clearChat = () => {
    stop();
    setMessages([]);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  // One list for real messages AND the "waiting for first token" placeholder. The live assistant
  // bubble always has the key "assistant-live", so the thinking dots turn into text inside the same
  // element: a handoff, not a swap, so nothing flickers.
  const items = messages.map((message, index) => ({
    key: message.role === "assistant" && index === messages.length - 1 && busy ? "assistant-live" : message.id,
    role: message.role,
    text: textOf(message),
    live: message.role === "assistant" && index === messages.length - 1 && busy,
  }));
  if (status === "submitted") {
    items.push({ key: "assistant-live", role: "assistant", text: "", live: true });
  }

  return (
    <div className="mx-auto flex h-dvh max-w-2xl flex-col">
      <header className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
        <div className="min-w-0">
          <h1 className="text-base font-semibold">Streaming chat</h1>
          <p className="truncate text-xs text-[var(--muted)]">{modelLabel ? `Model: ${modelLabel}` : "\u00a0"}</p>
        </div>
        <button
          type="button"
          onClick={clearChat}
          disabled={messages.length === 0}
          className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm disabled:opacity-40"
        >
          Clear
        </button>
      </header>

      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollerRef}
          onScroll={onScroll}
          role="log"
          aria-live="polite"
          aria-busy={busy}
          aria-label="Conversation"
          className="h-full overflow-y-auto px-4 py-4"
        >
          {items.length === 0 ? (
            <div className="mt-10 text-center">
              <p className="text-sm text-[var(--muted)]">Ask something. The answer streams in as it is written.</p>
              <div className="mt-4 flex flex-col items-center gap-2">
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => send(suggestion)}
                    className="rounded-full border border-[var(--border)] bg-white px-4 py-2 text-sm"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <ul className="space-y-3">
              {items.map((item) => (
                <li key={item.key} className={`msg-in flex ${item.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div
                    className={
                      item.role === "user"
                        ? "max-w-[85%] rounded-2xl rounded-br-sm bg-[var(--text)] px-4 py-2.5 text-[15px] leading-6 text-[var(--bg)]"
                        : "max-w-[92%] rounded-2xl rounded-bl-sm border border-[var(--border)] bg-white px-4 py-2.5 text-[15px] leading-6"
                    }
                  >
                    {item.role === "assistant" && item.live && item.text === "" ? (
                      <span role="status" aria-label="Thinking" className="flex h-6 items-center gap-1">
                        <span className="dot" />
                        <span className="dot" />
                        <span className="dot" />
                      </span>
                    ) : item.role === "user" ? (
                      <p className="whitespace-pre-wrap break-words">{item.text}</p>
                    ) : (
                      <RichText text={item.text} streaming={item.live} />
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {status === "error" && (
            <div role="alert" className="mt-3 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900">
              Something went wrong getting a reply.{" "}
              <button type="button" onClick={() => void regenerate()} className="font-semibold underline">
                Try again
              </button>
            </div>
          )}
        </div>

        {showJump && (
          <button
            type="button"
            onClick={jumpToLatest}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white shadow-md"
          >
            Jump to latest
          </button>
        )}
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          send(input);
        }}
        className="flex items-end gap-2 border-t border-[var(--border)] px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <label htmlFor="chat-input" className="sr-only">
          Message
        </label>
        <textarea
          id="chat-input"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={onKeyDown}
          rows={1}
          placeholder="Type a message"
          className="max-h-32 min-h-11 flex-1 resize-none rounded-xl border border-[var(--border)] bg-white px-3 py-2.5 text-base leading-6"
        />
        {busy ? (
          <button
            type="button"
            onClick={() => stop()}
            className="h-11 rounded-xl border border-[var(--text)] px-4 text-sm font-semibold"
          >
            Stop
            <span className="sr-only"> generating</span>
          </button>
        ) : (
          <button
            type="submit"
            disabled={!input.trim()}
            className="h-11 rounded-xl bg-[var(--accent)] px-4 text-sm font-semibold text-white disabled:opacity-40"
          >
            Send
          </button>
        )}
      </form>
    </div>
  );
}
