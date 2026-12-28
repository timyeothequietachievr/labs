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

function marked(text: string, ranges: Range[], offset: number, highlightClass: string): ReactNode {
  const nodes: ReactNode[] = [];
  let last = 0;
  for (const range of ranges) {
    const start = Math.max(0, range.start - offset);
    const end = Math.min(text.length, range.end - offset);
    if (start >= end) continue;
    if (start > last) nodes.push(text.slice(last, start));
    nodes.push(
      <mark key={start} data-cv-text-highlight className={`rounded-[2px] ${highlightClass} text-charcoal`}>
        {text.slice(start, end)}
      </mark>,
    );
    last = end;
  }
  if (!nodes.length) return text;
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

type InlinePart = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  underline?: boolean;
  code?: boolean;
  href?: string;
};

function parseInline(text: string, style: Omit<InlinePart, "text"> = {}): InlinePart[] {
  const out: InlinePart[] = [];
  const pattern =
    /(\*\*[^*]+(?:\*(?!\*)[^*]*)*\*\*|~~[^~]+~~|`[^`]+`|<u>.*?<\/u>|\[[^\]\n]+\]\((?:https?:\/\/|mailto:)[^)\s]+\)|(?<![\p{L}\p{N}_])_[^_\n]+_(?![\p{L}\p{N}_])|(?<![\p{L}\p{N}*])\*[^*\n]+\*(?![\p{L}\p{N}*]))/gu;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > last) out.push({ ...style, text: text.slice(last, index) });
    const token = match[0];
    if (token.startsWith("**")) {
      out.push(...parseInline(token.slice(2, -2), { ...style, bold: true }));
    } else if (token.startsWith("~~")) {
      out.push(...parseInline(token.slice(2, -2), { ...style, strike: true }));
    } else if (token.startsWith("`")) {
      out.push({ ...style, code: true, text: token.slice(1, -1) });
    } else if (token.startsWith("<u>")) {
      out.push(...parseInline(token.slice(3, -4), { ...style, underline: true }));
    } else if (token.startsWith("[")) {
      const link = token.match(/^\[([^\]]+)\]\((.+)\)$/)!;
      out.push(...parseInline(link[1], { ...style, href: link[2] }));
    } else {
      out.push(...parseInline(token.slice(1, -1), { ...style, italic: true }));
    }
    last = index + token.length;
  }
  if (last < text.length) out.push({ ...style, text: text.slice(last) });
  return out;
}

function inline(
  text: string,
  keyPrefix: string,
  highlights: string[],
  highlightClass = "bg-ember-200",
): ReactNode[] {
  const parts = parseInline(text);
  const ranges = highlightRanges(parts.map((part) => part.text).join(""), highlights);
  let offset = 0;
  return parts.map((part, index) => {
    let content: ReactNode = marked(part.text, ranges, offset, highlightClass);
    offset += part.text.length;
    if (part.code) content = <code className="rounded bg-paper-100 px-1 text-[0.9em]">{content}</code>;
    if (part.bold) content = <strong className="font-bold text-charcoal">{content}</strong>;
    if (part.italic) content = <em>{content}</em>;
    if (part.strike) content = <s>{content}</s>;
    if (part.underline) content = <u>{content}</u>;
    if (part.href) {
      content = (
        <a href={part.href} target="_blank" rel="noreferrer" className="underline underline-offset-2">
          {content}
        </a>
      );
    }
    return <span key={`${keyPrefix}-${index}`}>{content}</span>;
  });
}

type ListItem = { text: string; depth: number; ordered: boolean; number?: number };

function tableCells(line: string) {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
}

export function CvMarkdown({
  markdown,
  highlights = [],
  highlightTone,
}: {
  markdown: string;
  highlights?: string[];
  highlightTone?: "green" | "red";
}) {
  if (!markdown.trim()) {
    return <p className="text-sm text-warm-500">Nothing to show yet.</p>;
  }

  const highlightClass =
    highlightTone === "green" ? "bg-green-200" : highlightTone === "red" ? "bg-red-200" : "bg-ember-200";
  const renderInline = (text: string, keyPrefix: string, terms: string[]) =>
    inline(text, keyPrefix, terms, highlightClass);

  const lines = markdown.replace(/\r/g, "").split("\n");
  const nodes: ReactNode[] = [];
  let list: ListItem[] = [];

  const flushList = () => {
    if (!list.length) return;
    const items = list;
    list = [];
    const ordered = items[0].ordered && items.every((item) => item.ordered || item.depth > 0);
    const children = items.map((item, index) => (
      <li
        key={index}
        value={ordered && item.depth === 0 ? item.number : undefined}
        className={`font-reading text-[15px] leading-relaxed text-warm-700 ${
          item.depth > 0 ? "ml-5 list-[circle]" : ""
        }`}
      >
        {renderInline(item.text, `li-${nodes.length}-${index}`, highlights)}
      </li>
    ));
    nodes.push(
      ordered ? (
        <ol key={`ol-${nodes.length}`} start={items[0].number} className="my-2 list-decimal space-y-1 pl-5">
          {children}
        </ol>
      ) : (
        <ul key={`ul-${nodes.length}`} className="my-2 list-disc space-y-1 pl-5">
          {children}
        </ul>
      ),
    );
  };

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const bullet = line.match(/^(\s*)[-*+•]\s+(.*)$/);
    const numbered = line.match(/^(\s*)(\d+)[.)]\s+(.*)$/);
    if (bullet || numbered) {
      const ordered = Boolean(numbered);
      const depth = Math.floor((bullet || numbered)![1].replace(/\t/g, "  ").length / 2);
      if (list.length && depth === 0 && list[0].ordered !== ordered) flushList();
      let text = bullet ? bullet[2] : numbered![3];
      text = text.replace(/^\[ \]\s+/, "☐ ").replace(/^\[x\]\s+/i, "☑ ");
      list.push({ text, depth, ordered, number: numbered ? Number(numbered[2]) : undefined });
      continue;
    }
    if (!line.trim()) {
      // Keep consecutive list items together across blank lines.
      const next = lines.slice(index + 1).find((item) => item.trim());
      if (list.length && next && /^\s*(?:[-*+•]|\d+[.)])\s+/.test(next)) continue;
      flushList();
      continue;
    }
    if (list.length && /^\s{2,}\S/.test(line)) {
      list[list.length - 1].text += ` ${line.trim()}`;
      continue;
    }
    flushList();

    if (/^\s*```/.test(line)) {
      const code: string[] = [];
      while (index + 1 < lines.length && !/^\s*```/.test(lines[index + 1])) {
        code.push(lines[++index]);
      }
      index++;
      nodes.push(
        <pre key={index} className="my-2 overflow-auto rounded bg-paper-100 p-2 text-sm">
          <code>{code.join("\n")}</code>
        </pre>,
      );
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      const level = heading[1].length;
      const content = renderInline(heading[2], `h${level}-${index}`, highlights);
      if (level === 1) {
        nodes.push(<h1 key={index} className="mt-5 font-display text-[28px] leading-tight text-charcoal first:mt-0">{content}</h1>);
      } else if (level === 2) {
        nodes.push(<h2 key={index} className="mt-5 border-b border-paper-200 pb-1 font-display text-xl text-ink">{content}</h2>);
      } else if (level === 3) {
        nodes.push(<h3 key={index} className="mt-4 text-[17px] font-bold text-charcoal">{content}</h3>);
      } else {
        nodes.push(<h4 key={index} className="mt-3 text-[15px] font-bold text-charcoal">{content}</h4>);
      }
      continue;
    }

    if (/^\s*(?:---+|\*\*\*+|___+)\s*$/.test(line)) {
      nodes.push(<hr key={index} className="my-4 border-paper-200" />);
      continue;
    }

    if (line.startsWith("> ")) {
      nodes.push(
        <blockquote key={index} className="my-2 border-l-2 border-paper-200 pl-3 font-reading text-[15px] leading-relaxed text-warm-700">
          {renderInline(line.slice(2), `q-${index}`, highlights)}
        </blockquote>,
      );
      continue;
    }

    if (/^\s*\|.*\|\s*$/.test(line)) {
      const rows: string[][] = [];
      let cursor = index;
      while (cursor < lines.length && /^\s*\|.*\|\s*$/.test(lines[cursor])) {
        const cells = tableCells(lines[cursor]);
        if (!cells.every((cell) => /^:?-{3,}:?$/.test(cell))) rows.push(cells);
        cursor++;
      }
      index = cursor - 1;
      nodes.push(
        <div key={index} className="my-2 overflow-auto">
          <table className="w-full border-collapse font-reading text-[15px] text-warm-700">
            <tbody>
              {rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, c) => (
                    <td key={c} className="border border-paper-200 px-2 py-1">
                      {renderInline(cell, `t-${index}-${r}-${c}`, highlights)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    nodes.push(
      <p key={index} className="my-1 font-reading text-[15px] leading-relaxed text-warm-700">
        {renderInline(line, `p-${index}`, highlights)}
      </p>,
    );
  }
  flushList();
  return <div className="cv-markdown">{nodes}</div>;
}
