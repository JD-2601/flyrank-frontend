/**
 * Tiny streaming-aware renderer helpers.
 * Raw streamed markdown breaks mid-stream (an unclosed ``` fence swallows the page, a lone ** shows
 * up as literal asterisks). These helpers make every partial string safe to render.
 */

export type Block =
  | { kind: "text"; text: string }
  | { kind: "code"; lang: string; code: string; closed: boolean };

export type Inline = { type: "text" | "bold" | "code"; value: string };

/** Split into prose and fenced code blocks. An unclosed fence becomes an "open" code block. */
export function splitBlocks(source: string): Block[] {
  const blocks: Block[] = [];
  let prose: string[] = [];
  let code: string[] = [];
  let lang = "";
  let inCode = false;

  const flushProse = () => {
    const text = prose.join("\n").trim();
    if (text) blocks.push({ kind: "text", text });
    prose = [];
  };

  for (const line of source.split("\n")) {
    if (!inCode) {
      const open = /^\s*```(\w*)\s*$/.exec(line);
      if (open) {
        flushProse();
        inCode = true;
        lang = open[1];
        code = [];
      } else {
        prose.push(line);
      }
    } else if (/^\s*```\s*$/.test(line)) {
      blocks.push({ kind: "code", lang, code: code.join("\n"), closed: true });
      inCode = false;
    } else {
      code.push(line);
    }
  }

  if (inCode) blocks.push({ kind: "code", lang, code: code.join("\n"), closed: false });
  else flushProse();
  return blocks;
}

/**
 * While streaming, hide markers that are not closed yet: a trailing "`" or "``" (a fence being
 * typed), and the last unmatched "**" or "`". The text after them stays visible, only the stray
 * marker disappears, so nothing flashes and nothing breaks.
 */
export function stripDanglingMarkers(text: string): string {
  // A line that is only 1-2 backticks at the very end is a fence being typed. A closing tick that
  // follows text (the end of `code`) is NOT touched.
  let out = text.replace(/(^|\n)[ \t]*`{1,2}$/, "$1");
  out = removeLastIfOdd(out, "**");
  out = removeLastIfOdd(out, "`");
  return out;
}

function removeLastIfOdd(text: string, marker: string): string {
  const count = text.split(marker).length - 1;
  if (count % 2 === 0) return text;
  const index = text.lastIndexOf(marker);
  return text.slice(0, index) + text.slice(index + marker.length);
}

/** Closed **bold** and `code` pairs only. Anything unclosed stays plain text. */
export function tokenizeInline(text: string): Inline[] {
  const tokens: Inline[] = [];
  const pattern = /(\*\*[^*\n]+\*\*|`[^`\n]+`)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > last) tokens.push({ type: "text", value: text.slice(last, index) });
    const raw = match[0];
    if (raw.startsWith("**")) tokens.push({ type: "bold", value: raw.slice(2, -2) });
    else tokens.push({ type: "code", value: raw.slice(1, -1) });
    last = index + raw.length;
  }
  if (last < text.length) tokens.push({ type: "text", value: text.slice(last) });
  return tokens;
}
