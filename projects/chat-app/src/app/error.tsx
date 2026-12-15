"use client";

// Catches crashes in the page itself (not chat reply failures, which Chat.tsx handles).
export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex h-dvh max-w-2xl flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-base font-semibold">This page hit a problem</h1>
      <p className="text-sm text-[var(--muted)]">Your saved conversation is safe. Reload the view to continue.</p>
      <button
        type="button"
        onClick={() => reset()}
        className="h-11 rounded-xl bg-[var(--accent)] px-5 text-sm font-semibold text-white"
      >
        Reload view
      </button>
    </div>
  );
}