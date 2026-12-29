import { escapeRegExp } from "./text";

const PROTECTED =
  /(\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\((?:https?:\/\/|mailto:)[^)\s]+\)|https?:\/\/[^\s<>]+|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/gi;

/** Bold a term without inserting emphasis inside existing bold text, links, or addresses. */
export function boldOutsideFormatting(markdown: string, term: string): string {
  const re = new RegExp(`(?<!\\*)\\b(${escapeRegExp(term)})\\b(?!\\*)`, "gi");
  return markdown
    .split(PROTECTED)
    .map((part, index) => {
      if (index % 2 === 0) return part.replace(re, "**$1**");
      const link = part.match(/^\[([^\]\n]+)\]\((.+)\)$/);
      if (link) return `[${boldOutsideFormatting(link[1], term)}](${link[2]})`;
      return part;
    })
    .join("");
}

const BOLD_SPAN = /\*\*([^*\n]+(?:\*(?!\*)[^*\n]*)*)\*\*/g;

type BoldLine = { text: string; bold: boolean[] };

/** Reads one line with its ** markers removed, noting which characters were bold. */
function readBold(line: string): BoldLine {
  let text = "";
  const bold: boolean[] = [];
  const take = (from: number, to: number, on: boolean) => {
    for (let i = from; i < to; i++) {
      text += line[i];
      bold.push(on);
    }
  };
  let last = 0;
  for (const match of line.matchAll(BOLD_SPAN)) {
    const at = match.index ?? 0;
    take(last, at, false);
    take(at + 2, at + 2 + match[1].length, true);
    last = at + match[0].length;
  }
  take(last, line.length, false);
  return { text, bold };
}

function writeBold(text: string, bold: boolean[]) {
  let out = "";
  for (let i = 0; i < text.length; ) {
    let end = i;
    while (end < text.length && bold[end] === bold[i]) end++;
    const part = text.slice(i, end);
    const core = part.trim();
    if (bold[i] && core && !core.includes("*")) out += part.replace(core, () => `**${core}**`);
    else out += part;
    i = end;
  }
  return out;
}

export function removeBold(line: string) {
  return readBold(line).text;
}

export function isBoldAt(source: string, needle: string) {
  if (!needle) return false;
  for (const line of source.split("\n")) {
    const read = readBold(line);
    const at = read.text.indexOf(needle);
    if (at >= 0) return read.bold.slice(at, at + needle.length).every(Boolean);
  }
  return false;
}

/** Removes `needle` from a line and keeps the bold on whatever remains. */
export function cutKeepingBold(line: string, needle: string | RegExp) {
  const pattern =
    typeof needle === "string"
      ? new RegExp(escapeRegExp(needle), "g")
      : new RegExp(needle.source, needle.flags.includes("g") ? needle.flags : `${needle.flags}g`);
  const read = readBold(line);
  let text = "";
  const bold: boolean[] = [];
  let last = 0;
  for (const match of read.text.matchAll(pattern)) {
    if (!match[0]) continue;
    const at = match.index ?? 0;
    text += read.text.slice(last, at);
    bold.push(...read.bold.slice(last, at));
    last = at + match[0].length;
  }
  if (!last) return line;
  return writeBold(text + read.text.slice(last), [...bold, ...read.bold.slice(last)]);
}

/** Trims separators from both ends of a line, keeping its bold intact. */
export function tidyContactLine(line: string) {
  const read = readBold(line);
  let text = "";
  const bold: boolean[] = [];
  for (let i = 0; i < read.text.length; i++) {
    const char = read.text[i];
    if (char === "|") {
      text = text.trimEnd();
      bold.length = text.length;
      text += text ? " | " : "";
      while (bold.length < text.length) bold.push(false);
      while (/\s/.test(read.text[i + 1] || "")) i++;
      continue;
    }
    text += char;
    bold.push(read.bold[i]);
  }
  const start = text.match(/^[\s|,;·•-]*/)![0].length;
  const end = Math.max(start, text.length - text.match(/[\s|,;·•-]*$/)![0].length);
  return writeBold(text.slice(start, end), bold.slice(start, end));
}

const MARKDOWN_PREFIX = /^(\s*(?:(?:[-*+•]|\d+[.)]|#{1,6}|>)\s+)?)/;

type BoldSource = { text: string; bold: boolean[]; lower: string };

/** Prepares a source CV so its bold can be carried over to rewrapped plain text. */
export function boldSource(source: string): BoldSource {
  let text = " ";
  const bold = [false];
  for (const raw of source.replace(/\r/g, "").split("\n")) {
    const read = readBold(raw.replace(/^(\s*)(?:[-*+•]|#{1,6})\s+/, "$1"));
    for (let i = 0; i < read.text.length; i++) {
      const space = /\s/.test(read.text[i]);
      if (space && text.endsWith(" ")) continue;
      text += space ? " " : read.text[i];
      bold.push(read.bold[i]);
    }
    if (!text.endsWith(" ")) {
      text += " ";
      bold.push(false);
    }
  }
  const lower = text.toLowerCase();
  return { text, bold, lower: lower.length === text.length ? lower : text };
}

export function hasBold(source: BoldSource) {
  return source.bold.some(Boolean);
}

function locate(source: BoldSource, needle: string, from: number) {
  const folded = needle.toLowerCase();
  const word = /[\p{L}\p{N}]/u;
  for (const start of [from, 0]) {
    for (let at = source.text.indexOf(needle, start); at >= 0; at = source.text.indexOf(needle, at + 1)) {
      if (!word.test(source.text[at - 1] || "") && !word.test(source.text[at + needle.length] || "")) return at;
    }
  }
  return folded.length === needle.length ? source.lower.indexOf(folded) : -1;
}

export type BoldCarry = { source: BoldSource; cursor: number };

/** Puts the source's bold back onto one plain line built from that source. */
export function carryBold(line: string, carry: BoldCarry): string {
  const prefix = line.match(MARKDOWN_PREFIX)![0];
  const body = line.slice(prefix.length);
  if (!body.trim() || body.includes("**")) return line;
  const bold = new Array<boolean>(body.length).fill(false);
  const before = carry.cursor;
  const apply = (start: number, end: number, at: number) => {
    for (let i = start; i < end; i++) bold[i] = carry.source.bold[at + i - start];
    carry.cursor = at + end - start;
  };
  const whole = body.trimEnd();
  const at = locate(carry.source, whole, carry.cursor);
  if (at >= 0) {
    apply(0, whole.length, at);
    // Short labels repeat, so only longer lines move the reading position.
    if (whole.length < 12 && carry.cursor > before + 400) carry.cursor = before;
  } else {
    // The line was reassembled, so match it one stretch of words at a time.
    const words = [...body.matchAll(/\S+/g)].map((m) => ({ start: m.index ?? 0, end: (m.index ?? 0) + m[0].length }));
    for (let i = 0; i < words.length; ) {
      let found = -1;
      let j = i;
      let length = 0;
      // Grow the stretch while it still occurs in the source.
      for (let k = i; k < words.length; k++) {
        const piece = body.slice(words[i].start, words[k].end);
        let hit = locate(carry.source, piece, carry.cursor);
        let size = piece.length;
        if (hit < 0) {
          // Ignore punctuation the baseline changed at the end, such as a closing comma.
          const trimmed = piece.replace(/[\s:,;()]+$/, "");
          if (trimmed && trimmed !== piece) {
            hit = locate(carry.source, trimmed, carry.cursor);
            size = trimmed.length;
          }
        }
        if (hit < 0) {
          if (k === i) continue;
          break;
        }
        found = hit;
        j = k;
        length = size;
      }
      // A single short word is too ambiguous unless it continues where the last stretch ended.
      if (found >= 0 && j === i && length < 8 && Math.abs(found - carry.cursor) > 4) found = -1;
      if (found < 0) {
        i++;
        continue;
      }
      apply(words[i].start, words[i].start + length, found);
      i = j + 1;
    }
  }
  return bold.some(Boolean) ? prefix + writeBold(body, bold) : line;
}

export function carryBoldToMarkdown(markdown: string, source: BoldSource) {
  const carry = { source, cursor: 0 };
  return markdown
    .split("\n")
    .map((line) => carryBold(line, carry))
    .join("\n");
}

/** Bold spans of a line with the offsets where they sit in the plain text. */
export function boldSpans(line: string) {
  const spans: { text: string; at: number; raw: [number, number] }[] = [];
  let removed = 0;
  for (const match of line.matchAll(BOLD_SPAN)) {
    const start = match.index ?? 0;
    spans.push({ text: match[1], at: start - removed, raw: [start, start + match[0].length] });
    removed += 4;
  }
  return spans;
}

export type BoldSpan = ReturnType<typeof boldSpans>[number];

export function unwrapBold(line: string, drop: (span: BoldSpan) => boolean) {
  let out = "";
  let last = 0;
  for (const span of boldSpans(line)) {
    if (!drop(span)) continue;
    out += line.slice(last, span.raw[0]) + span.text;
    last = span.raw[1];
  }
  return out + line.slice(last);
}
