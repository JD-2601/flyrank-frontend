import { Fragment } from "react";
import { splitBlocks, stripDanglingMarkers, tokenizeInline } from "@/lib/stream-markdown";

export default function RichText({ text, streaming }: { text: string; streaming: boolean }) {
  const blocks = splitBlocks(text);
  return (
    <>
      {blocks.map((block, index) => {
        if (block.kind === "code") {
          return (
            <pre
              key={index}
              className="my-2 overflow-x-auto rounded-md bg-[#111111] p-3 text-[13px] leading-5 text-[#fafafa]"
            >
              <code>{block.code}</code>
            </pre>
          );
        }
        const isLast = index === blocks.length - 1;
        const safe = streaming && isLast ? stripDanglingMarkers(block.text) : block.text;
        return (
          <p key={index} className="whitespace-pre-wrap break-words [&:not(:first-child)]:mt-2">
            {tokenizeInline(safe).map((token, i) => (
              <Fragment key={i}>
                {token.type === "bold" ? (
                  <strong>{token.value}</strong>
                ) : token.type === "code" ? (
                  <code className="rounded bg-black/5 px-1 py-0.5 text-[0.9em]">{token.value}</code>
                ) : (
                  token.value
                )}
              </Fragment>
            ))}
          </p>
        );
      })}
    </>
  );
}
