"use client";

import dynamic from "next/dynamic";

// Browser-only: the saved conversation lives in localStorage, which the server cannot read.
const Chat = dynamic(() => import("@/components/Chat"), {
  ssr: false,
  loading: () => <div className="h-dvh" aria-busy="true" />,
});

export default function ChatClient() {
  return <Chat />;
}
