"use client";

import { useEffect, useRef } from "react";
import { CvMarkdown } from "@/lib/cv-tool/markdown";
import { bulletIssueLabel } from "@/lib/cv-tool/change-groups";
import { focusTerms, locateFocusLine, locateSection, type FocusItem } from "@/lib/cv-tool/section-focus";
import type { ChangeItem, QuestionItem } from "@/lib/cv-tool/types";

export function CvSectionView({
  markdown,
  label,
  focus,
  changes,
  questions,
  editing,
  draft,
  busy,
  onEdit,
  onDraft,
  onSave,
  onCancel,
}: {
  markdown: string;
  label: string;
  focus: (FocusItem & { nonce: number }) | null;
  changes: ChangeItem[];
  questions: QuestionItem[];
  editing: boolean;
  draft: string;
  busy: boolean;
  onEdit: () => void;
  onDraft: (draft: string) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const highlighted = useRef<HTMLDivElement>(null);
  const nonce = focus?.nonce;

  useEffect(() => {
    if (nonce === undefined) return;
    const frame = requestAnimationFrame(() => {
      const box = container.current;
      const element = highlighted.current;
      if (!box || !element) return;
      const boxRect = box.getBoundingClientRect();
      const rect = element.getBoundingClientRect();
      const offset = rect.height <= box.clientHeight - 24 ? (box.clientHeight - rect.height) / 2 : 12;
      const top = box.scrollTop + rect.top - boxRect.top - offset;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      box.scrollTo({ top: Math.max(0, top), behavior: reduced ? "auto" : "smooth" });
      if (boxRect.top < 0 || boxRect.bottom > window.innerHeight) {
        box.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [nonce]);

  if (!focus) {
    return (
      <div ref={container} className="min-h-0 flex-1 overflow-auto p-3" aria-label={label}>
        <CvMarkdown markdown={markdown} />
      </div>
    );
  }

  const target = locateSection(markdown, focus.section, focus.id);
  // Edit keeps the role or section. The highlight wraps only the line the item is about.
  const highlight = editing ? target : locateFocusLine(markdown, target, focus);
  const before = markdown.slice(0, highlight.start);
  const selected = markdown.slice(highlight.start, highlight.end);
  const after = markdown.slice(highlight.end);
  const terms = focusTerms(markdown, highlight, focus);
  const done = focus.bucket === "done";
  const rows = Math.min(16, Math.max(4, draft.split("\n").length + 1));
  const highlightLine = selected.replace(/\*\*/g, "").replace(/^#+\s+/, "").replace(/^[-•]\s+/, "").trim();
  const issueLabel = !editing && !target.missing ? bulletIssueLabel(markdown, changes, questions, focus.section, selected) : "";
  const boxLabel = target.missing
    ? `${focus.section} is missing. Add it here.`
    : issueLabel || focus.section;

  return (
    <div ref={container} className="min-h-0 flex-1 overflow-auto p-3" aria-label={label}>
      {before.trim() ? <CvMarkdown markdown={before} /> : null}
      <div
        ref={highlighted}
        data-cv-highlight={focus.section}
        data-cv-highlight-line={highlightLine || undefined}
        data-cv-highlight-label={boxLabel}
        data-cv-highlight-status={done ? "done" : "pending"}
        data-cv-missing={target.missing ? "true" : undefined}
        role="region"
        aria-label={`${highlightLine || focus.section} in ${label}`}
        className={`my-3 rounded-[6px] border-2 p-3 ${
          done ? "border-green-600 bg-green-100/70" : "border-red-600 bg-red-100/70"
        } ${target.missing ? "border-dashed" : ""}`}
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className={`text-xs font-semibold ${done ? "text-green-800" : "text-red-800"}`}>
            {boxLabel}
          </p>
          {editing ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className="h-7 rounded-[4px] border border-charcoal bg-white px-2.5 text-xs font-semibold text-charcoal disabled:opacity-50"
                onClick={onCancel}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="h-7 rounded-[4px] bg-ember px-2.5 text-xs font-semibold text-paper disabled:opacity-50"
                onClick={onSave}
                disabled={busy || (target.whole && !draft.trim())}
              >
                Save
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="h-7 rounded-[4px] border border-charcoal bg-white px-2.5 text-xs font-semibold text-charcoal hover:bg-paper-soft disabled:opacity-50"
              onClick={onEdit}
              disabled={busy}
              aria-label={`Edit section ${focus.section}`}
            >
              Edit
            </button>
          )}
        </div>
        {editing ? (
          <textarea
            className="w-full resize-y rounded-[4px] border border-paper-200 bg-white p-2 font-mono text-[14.5px] leading-relaxed text-charcoal outline-none focus:border-ember"
            value={draft}
            onChange={(event) => onDraft(event.target.value)}
            aria-label={`Edit section ${focus.section} Markdown`}
            rows={rows}
            spellCheck
            autoFocus
            readOnly={busy}
          />
        ) : selected.trim() ? (
          <div className="[&_.cv-markdown>:first-child]:mt-0">
            <CvMarkdown markdown={selected} highlights={terms} highlightTone={done ? "green" : "red"} />
          </div>
        ) : null}
      </div>
      {after.trim() ? <CvMarkdown markdown={after} /> : null}
    </div>
  );
}
