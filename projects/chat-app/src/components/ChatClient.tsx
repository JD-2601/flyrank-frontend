"use client";

import dynamic from "next/dynamic";

// Same outer shape as the real chat (header, message area, input bar) so nothing jumps on load.
function ChatSkeleton() {
  return (
    <div className="mx-auto flex h-dvh max-w-2xl flex-col" role="status" aria-busy="true" aria-label="Loading chat">
      <header className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
        <div className="min-w-0">
          <div className="h-6 w-36 rounded bg-[var(--border)] motion-safe:animate-pulse" />
          <div className="h-4 w-52 rounded bg-[var(--border)] motion-safe:animate-pulse" />
        </div>
        <div className="h-[34px] w-16 rounded-md bg-[var(--border)] motion-safe:animate-pulse" />
      </header>

      <div className="min-h-0 flex-1 px-4 py-4">
        <div className="mt-10 flex flex-col items-center gap-2">
          <div className="h-5 w-64 rounded bg-[var(--border)] motion-safe:animate-pulse" />
          <div className="mt-2 h-10 w-72 rounded-full bg-[var(--border)] motion-safe:animate-pulse" />
          <div className="h-10 w-80 max-w-full rounded-full bg-[var(--border)] motion-safe:animate-pulse" />
          <div className="h-10 w-64 rounded-full bg-[var(--border)] motion-safe:animate-pulse" />
        </div>
      </div>

      <div className="flex items-end gap-2 border-t border-[var(--border)] px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="min-h-11 flex-1 rounded-xl bg-[var(--border)] motion-safe:animate-pulse" />
        <div className="h-11 w-[68px] rounded-xl bg-[var(--border)] motion-safe:animate-pulse" />
      </div>
    </div>
  );
}

// Browser-only: the saved conversation lives in localStorage, which the server cannot read.
const Chat = dynamic(() => import("@/components/Chat"), {
  ssr: false,
  loading: () => <ChatSkeleton />,
});

export default function ChatClient() {
  return <Chat />;
}
