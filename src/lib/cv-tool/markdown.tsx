import type { ReactNode } from "react";

type Range = { start: number; end: number };

function highlightRanges(text: string, highlights: string[]): Range[] {
  if (!highlights.length) return [];
  const sorted = [...highlights].sort((a, b) => b.length - a.length);
  const pattern = new RegExp(
    `(${sorted.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`,
    "gi",
  );
  const ranges: Range[] = [];
  const word = /[\p{L}\p{N}]/u;
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (
      (word.test(match[0][0]) && start > 0 && word.test(text[start - 1])) ||
      (word.test(match[0][match[0].length - 1]) && end < text.length && word.test(text[end]))
    ) {
      continue;
    }
    ranges.push({ start, end });
  }
  return ranges;
}

function marked(text: string, ranges: Range[], offset: number): ReactNode {
  const nodes: ReactNode[] = [];
  let last = 0;
  for (const range of ranges) {
    const start = Math.max(0, range.start - offset);
    const end = Math.min(text.length, range.end - offset);
    if (start >= end) continue;
    if (start > last) nodes.push(text.slice(last, start));
    nodes.push(
      <mark key={start} data-cv-text-highlight className="rounded-[2px] bg-ember-200 text-charcoal">
        {text.slice(start, end)}
      </mark>,
    );
    last = end;
  }
  if (!nodes.length) return text;
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function inline(text: string, keyPrefix: string, highlights: string[]): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g).map((part) => {
    const bold = part.startsWith("**") && part.endsWith("**");
    return { bold, text: bold ? part.slice(2, -2) : part };
  });
  const ranges = highlightRanges(parts.map((part) => part.text).join(""), highlights);
  let offset = 0;
  return parts.map((part, index) => {
    const content = marked(part.text, ranges, offset);
    offset += part.text.length;
    return part.bold ? (
      <strong key={`${keyPrefix}-${index}`} className="font-bold text-charcoal">
        {content}
      </strong>
    ) : (
      <span key={`${keyPrefix}-${index}`}>{content}</span>
    );
  });
}

export function CvMarkdown({
  markdown,
  highlights = [],
}: {
  markdown: string;
  highlights?: string[];
}) {
  if (!markdown.trim()) {
    return <p className="text-sm text-warm-500">Nothing to show yet.</p>;
  }

  const lines = markdown.replace(/\r/g, "").split("\n");
  const nodes: ReactNode[] = [];
  let list: string[] = [];

  const flushList = () => {
    if (!list.length) return;
    const items = list;
    list = [];
    nodes.push(
      <ul key={`ul-${nodes.length}`} className="my-2 list-disc space-y-1 pl-5">
        {items.map((item, index) => (
          <li key={index} className="font-reading text-[15px] leading-relaxed text-warm-700">
            {inline(item, `li-${nodes.length}-${index}`, highlights)}
          </li>
        ))}
      </ul>,
    );
  };

  lines.forEach((line, index) => {
    if (line.startsWith("- ")) {
      list.push(line.slice(2));
      return;
    }
    flushList();
    if (!line.trim()) return;
    if (line.startsWith("# ")) {
      nodes.push(
        <h1 key={index} className="font-display text-[28px] leading-tight text-charcoal">
          {inline(line.slice(2), `h1-${index}`, highlights)}
        </h1>,
      );
      return;
    }
    if (line.startsWith("## ")) {
      nodes.push(
        <h2 key={index} className="mt-4 font-display text-xl text-ink">
          {inline(line.slice(3), `h2-${index}`, highlights)}
        </h2>,
      );
      return;
    }
    if (line.startsWith("### ")) {
      nodes.push(
        <h4 key={index} className="mt-3 text-[16px] font-bold text-charcoal">
          {inline(line.slice(4), `h3-${index}`, highlights)}
        </h4>,
      );
      return;
    }
    nodes.push(
      <p key={index} className="font-reading text-[15px] leading-relaxed text-warm-700">
        {inline(line, `p-${index}`, highlights)}
      </p>,
    );
  });
  flushList();
  return <div className="cv-markdown">{nodes}</div>;
}
