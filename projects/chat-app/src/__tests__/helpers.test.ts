import { describe, expect, it } from "vitest";
import { splitBlocks, stripDanglingMarkers, tokenizeInline } from "@/lib/stream-markdown";
import { isNearBottom } from "@/lib/scroll";

describe("splitBlocks", () => {
  it("splits prose and a closed code fence", () => {
    const blocks = splitBlocks("Intro\n```ts\nconst a = 1;\n```\nOutro");
    expect(blocks).toEqual([
      { kind: "text", text: "Intro" },
      { kind: "code", lang: "ts", code: "const a = 1;", closed: true },
      { kind: "text", text: "Outro" },
    ]);
  });

  it("treats an unclosed fence mid-stream as an open code block, not as page text", () => {
    const blocks = splitBlocks("Look:\n```ts\nconst a = 1;\nconst b");
    expect(blocks[1]).toEqual({ kind: "code", lang: "ts", code: "const a = 1;\nconst b", closed: false });
  });
});

describe("stripDanglingMarkers", () => {
  it("hides an unclosed bold marker but keeps the text", () => {
    expect(stripDanglingMarkers("hello **wor")).toBe("hello wor");
  });
  it("hides an unclosed inline code tick", () => {
    expect(stripDanglingMarkers("use `debounc")).toBe("use debounc");
  });
  it("hides a fence being typed at the very end", () => {
    expect(stripDanglingMarkers("here:\n``")).toBe("here:\n");
  });
  it("leaves complete pairs alone", () => {
    expect(stripDanglingMarkers("**done** and `ok`")).toBe("**done** and `ok`");
  });
});

describe("tokenizeInline", () => {
  it("finds bold and code, leaves unclosed markers as plain text", () => {
    expect(tokenizeInline("a **b** c `d` **e")).toEqual([
      { type: "text", value: "a " },
      { type: "bold", value: "b" },
      { type: "text", value: " c " },
      { type: "code", value: "d" },
      { type: "text", value: " **e" },
    ]);
  });
});

describe("isNearBottom", () => {
  it("is true at the bottom and false once scrolled up", () => {
    expect(isNearBottom({ scrollTop: 900, scrollHeight: 1000, clientHeight: 100 })).toBe(true);
    expect(isNearBottom({ scrollTop: 500, scrollHeight: 1000, clientHeight: 100 })).toBe(false);
  });
});

describe("stripDanglingMarkers (regression)", () => {
  it("keeps the closing tick of a finished inline code span at the end", () => {
    expect(stripDanglingMarkers("use `debounce`")).toBe("use `debounce`");
  });
});
