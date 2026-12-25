"use client";

import { useMemo, useState } from "react";
import { escapeRegExp } from "@/lib/cv-tool/text";
import { keywordKey, type CvKeyword, type KeywordPriority } from "@/lib/cv-tool/keywords";

type JdLine = {
  kind: "h1" | "h2" | "h3" | "li" | "p";
  text: string;
};

function classifyLine(line: string, index: number, lines: string[]): JdLine | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("# ")) return { kind: "h1", text: trimmed.slice(2) };
  if (trimmed.startsWith("## ")) return { kind: "h2", text: trimmed.slice(3) };
  if (trimmed.startsWith("### ")) return { kind: "h3", text: trimmed.slice(4) };
  if (trimmed.startsWith("- ")) return { kind: "li", text: trimmed.slice(2) };
  const previousBlank = index === 0 || !lines[index - 1]?.trim();
  const next = lines[index + 1]?.trim() || "";
  const shortHeading =
    previousBlank &&
    trimmed.length <= 72 &&
    !/[.!?]$/.test(trimmed) &&
    trimmed.split(" ").length <= 10 &&
    Boolean(next);
  if (index === 0 && trimmed.length <= 90) return { kind: "h1", text: trimmed };
  if (shortHeading) return { kind: "h2", text: trimmed };
  return { kind: "p", text: trimmed };
}

function highlightKeywords(text: string, keywords: CvKeyword[]) {
  const ordered = [...keywords]
    .map((keyword) => keyword.text)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  if (!ordered.length) return [{ text, bold: false }];
  const re = new RegExp(`\\b(${ordered.map(escapeRegExp).join("|")})\\b`, "gi");
  const parts: { text: string; bold: boolean }[] = [];
  let last = 0;
  for (const match of text.matchAll(re)) {
    const index = match.index ?? 0;
    if (index > last) parts.push({ text: text.slice(last, index), bold: false });
    parts.push({ text: match[0], bold: true });
    last = index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), bold: false });
  return parts.length ? parts : [{ text, bold: false }];
}

function LineText({ text, keywords }: { text: string; keywords: CvKeyword[] }) {
  return (
    <>
      {highlightKeywords(text, keywords).map((part, index) =>
        part.bold ? (
          <strong key={index} className="font-bold text-charcoal">
            {part.text}
          </strong>
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </>
  );
}

export function JdReview({
  jd,
  keywords,
  onKeywordPriority,
}: {
  jd: string;
  keywords: CvKeyword[];
  onKeywordPriority: (text: string, priority: KeywordPriority | null) => void;
}) {
  const [menu, setMenu] = useState<{ text: string; x: number; y: number } | null>(null);
  const lines = useMemo(() => jd.replace(/\r/g, "").split("\n"), [jd]);
  const blocks = useMemo(
    () =>
      lines
        .map((line, index) => classifyLine(line, index, lines))
        .filter((line): line is JdLine => Boolean(line)),
    [lines],
  );

  function captureSelection(event: React.MouseEvent<HTMLDivElement>) {
    const selection = window.getSelection();
    const text = selection?.toString().replace(/\s+/g, " ").trim() || "";
    if (!text || text.length > 80 || !selection || selection.rangeCount === 0) {
      setMenu(null);
      return;
    }
    const range = selection.getRangeAt(0);
    if (!event.currentTarget.contains(range.commonAncestorContainer)) {
      setMenu(null);
      return;
    }
    const rect = range.getBoundingClientRect();
    const host = event.currentTarget.getBoundingClientRect();
    setMenu({
      text,
      x: Math.max(8, rect.left - host.left),
      y: Math.max(8, rect.bottom - host.top + 6),
    });
  }

  if (!jd.trim()) {
    return <p className="p-3 text-sm text-warm-500">Fetch a URL, load the sample JD, or paste the job description.</p>;
  }

  return (
    <div className="relative min-h-0 flex-1 overflow-auto p-3" onMouseUp={captureSelection}>
      <div className="jd-review space-y-2">
        {blocks.map((block, index) => {
          if (block.kind === "h1") {
            return (
              <h1 key={index} className="font-display text-[26px] leading-tight text-charcoal">
                <LineText text={block.text} keywords={keywords} />
              </h1>
            );
          }
          if (block.kind === "h2") {
            return (
              <h2 key={index} className="pt-2 font-display text-lg text-ink">
                <LineText text={block.text} keywords={keywords} />
              </h2>
            );
          }
          if (block.kind === "h3") {
            return (
              <h3 key={index} className="pt-1 text-sm font-bold uppercase tracking-wide text-ember">
                <LineText text={block.text} keywords={keywords} />
              </h3>
            );
          }
          if (block.kind === "li") {
            return (
              <p key={index} className="pl-4 font-reading text-[13px] leading-relaxed text-warm-700">
                <span className="mr-2">•</span>
                <LineText text={block.text} keywords={keywords} />
              </p>
            );
          }
          return (
            <p key={index} className="font-reading text-[13px] leading-relaxed text-warm-700">
              <LineText text={block.text} keywords={keywords} />
            </p>
          );
        })}
      </div>
      {menu ? (
        <div
          className="absolute z-10 rounded-[4px] border border-paper-200 bg-white p-2 shadow-sm"
          style={{ left: menu.x, top: menu.y }}
          role="dialog"
          aria-label="Keyword"
        >
          <p className="text-xs font-semibold text-charcoal">Keyword</p>
          <div className="mt-1 flex gap-1">
            {([1, 2] as KeywordPriority[]).map((priority) => {
              const selected =
                keywords.find((keyword) => keywordKey(keyword.text) === keywordKey(menu.text))?.priority ===
                priority;
              return (
                <button
                  key={priority}
                  type="button"
                  aria-pressed={selected}
                  className={`h-7 rounded-[4px] px-2 text-xs font-semibold ${
                    selected
                      ? "bg-ember text-paper"
                      : "border border-charcoal text-charcoal"
                  }`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    onKeywordPriority(menu.text, selected ? null : priority);
                  }}
                >
                  {priority === 1 ? "Priority 1" : "Priority 2"}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
