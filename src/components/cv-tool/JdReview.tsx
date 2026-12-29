"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { JdKeywordText } from "@/components/cv-tool/JdKeywordText";
import { keywordKey, type CvKeyword, type KeywordPriority } from "@/lib/cv-tool/keywords";
import { formatJobDescription } from "@/lib/cv-tool/job-description-text";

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
  let nextIndex = index + 1;
  while (nextIndex < lines.length && !lines[nextIndex]?.trim()) nextIndex += 1;
  const next = lines[nextIndex]?.trim() || "";
  const shortHeading =
    previousBlank &&
    trimmed.length <= 72 &&
    !/[.!?]$/.test(trimmed) &&
    /[A-Za-z]/.test(trimmed) &&
    !/^\d+[.)]\s/.test(trimmed) &&
    trimmed.split(" ").length <= 10 &&
    Boolean(next);
  if (index === 0 && trimmed.length <= 90) return { kind: "h1", text: trimmed };
  if (shortHeading) return { kind: "h2", text: trimmed };
  return { kind: "p", text: trimmed };
}

const MENU_GAP = 12;
const MENU_EDGE = 8;

function LineText({
  text,
  keywords,
  onRemove,
}: {
  text: string;
  keywords: CvKeyword[];
  onRemove: (phrase: string) => void;
}) {
  return <JdKeywordText text={text} keywords={keywords} onRemove={onRemove} />;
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
  function removePhrase(phrase: string) {
    const keyword = keywords.find((item) => keywordKey(item.text) === keywordKey(phrase));
    if (!keyword) return;
    setMenu(null);
    onKeywordPriority(keyword.text, null);
  }

  const [menu, setMenu] = useState<{ text: string; x: number; y: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const displayJd = useMemo(() => formatJobDescription(jd), [jd]);
  const lines = useMemo(() => displayJd.replace(/\r/g, "").split("\n"), [displayJd]);

  useLayoutEffect(() => {
    const node = menuRef.current;
    if (!menu || !node) return;
    const { width, height } = node.getBoundingClientRect();
    const maxLeft = window.innerWidth - width - MENU_EDGE;
    const maxTop = window.innerHeight - height - MENU_EDGE;
    let left = menu.x + MENU_GAP;
    let top = menu.y + MENU_GAP;
    if (left > maxLeft) left = menu.x - MENU_GAP - width;
    if (top > maxTop) top = menu.y - MENU_GAP - height;
    node.style.left = `${Math.min(Math.max(MENU_EDGE, left), maxLeft)}px`;
    node.style.top = `${Math.min(Math.max(MENU_EDGE, top), maxTop)}px`;
    node.style.visibility = "visible";
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [menu]);
  const blocks = useMemo(
    () =>
      lines
        .map((line, index) => classifyLine(line, index, lines))
        .filter((line): line is JdLine => Boolean(line)),
    [lines],
  );

  function captureSelection(event: React.MouseEvent<HTMLDivElement>) {
    if (event.target instanceof Element && event.target.closest('[aria-label="Keyword"], [data-keyword-remove]')) return;
    const selection = window.getSelection();
    const text = selection?.toString().replace(/×/g, "").replace(/\s+/g, " ").trim() || "";
    if (!text || text.length > 80 || !selection || selection.rangeCount === 0) {
      const target = event.target;
      const mark =
        target instanceof Element ? target.closest("[data-keyword-priority][data-keyword-text]") : null;
      if (mark && event.currentTarget.contains(mark)) {
        const phrase = (mark.getAttribute("data-keyword-text") || mark.textContent || "").replace(/\s+/g, " ").trim();
        const keyword = keywords.find((item) => keywordKey(item.text) === keywordKey(phrase));
        if (phrase && keyword) {
          setMenu({ text: keyword.text, x: event.clientX, y: event.clientY });
          return;
        }
      }
      setMenu(null);
      return;
    }
    const range = selection.getRangeAt(0);
    if (!event.currentTarget.contains(range.commonAncestorContainer)) {
      setMenu(null);
      return;
    }
    setMenu({ text, x: event.clientX, y: event.clientY });
  }

  if (!displayJd.trim()) {
    return <p className="p-3 text-sm text-warm-500">Fetch a URL, load the sample JD, or paste the job description.</p>;
  }

  return (
    <div className="relative min-h-0 flex-1 overflow-auto p-3" onMouseUp={captureSelection}>
      <div className="jd-review space-y-2">
        {blocks.map((block, index) => {
          if (block.kind === "h1") {
            return (
              <h1 key={index} className="font-display text-[26px] leading-tight text-charcoal">
                <LineText text={block.text} keywords={keywords} onRemove={removePhrase} />
              </h1>
            );
          }
          if (block.kind === "h2") {
            return (
              <h2 key={index} className="pt-2 font-display text-lg text-ink">
                <LineText text={block.text} keywords={keywords} onRemove={removePhrase} />
              </h2>
            );
          }
          if (block.kind === "h3") {
            return (
              <h3 key={index} className="pt-1 text-[16px] font-bold uppercase tracking-wide text-ember">
                <LineText text={block.text} keywords={keywords} onRemove={removePhrase} />
              </h3>
            );
          }
          if (block.kind === "li") {
            return (
              <p key={index} className="pl-4 font-reading text-[15px] leading-relaxed text-warm-700">
                <span className="mr-2">•</span>
                <LineText text={block.text} keywords={keywords} onRemove={removePhrase} />
              </p>
            );
          }
          return (
            <p key={index} className="font-reading text-[15px] leading-relaxed text-warm-700">
              <LineText text={block.text} keywords={keywords} onRemove={removePhrase} />
            </p>
          );
        })}
      </div>
      {menu ? (
        <div
          ref={menuRef}
          className="invisible fixed top-0 left-0 z-30 rounded-[4px] border border-paper-200 bg-white p-2 shadow-sm"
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
