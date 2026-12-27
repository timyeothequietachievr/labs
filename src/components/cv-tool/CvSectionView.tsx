"use client";

import { useEffect, useRef } from "react";
import { CvMarkdown } from "@/lib/cv-tool/markdown";
import { focusTerms, locateSection, type FocusItem } from "@/lib/cv-tool/section-focus";

export function CvSectionView({
  markdown,
  label,
  focus,
  editing,
  draft,
  busy,
  onEdit,
  onDraft,
  onSave,
  onCancel,
  onDismiss,
}: {
  markdown: string;
  label: string;
  focus: (FocusItem & { nonce: number }) | null;
  editing: boolean;
  draft: string;
  busy: boolean;
  onEdit: () => void;
  onDraft: (draft: string) => void;
  onSave: () => void;
  onCancel: () => void;
  onDismiss: () => void;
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
  const before = markdown.slice(0, target.start);
  const selected = markdown.slice(target.start, target.end);
  const after = markdown.slice(target.end);
  const terms = focusTerms(markdown, target, focus);
  const rows = Math.min(16, Math.max(4, draft.split("\n").length + 1));

  return (
    <div ref={container} className="min-h-0 flex-1 overflow-auto p-3" aria-label={label}>
      {before.trim() ? <CvMarkdown markdown={before} /> : null}
      <div
        ref={highlighted}
        data-cv-highlight={focus.section}
        data-cv-missing={target.missing ? "true" : undefined}
        role="region"
        aria-label={`${focus.section} in ${label}`}
        className={`my-3 rounded-[6px] border-2 border-ember bg-ember-100/60 p-3 ${target.missing ? "border-dashed" : ""}`}
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-ember-deep">
            {target.missing ? `${focus.section} is missing. Add it here.` : focus.section}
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
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className="h-7 rounded-[4px] border border-charcoal bg-white px-2.5 text-xs font-semibold text-charcoal hover:bg-paper-soft disabled:opacity-50"
                onClick={onEdit}
                disabled={busy}
                aria-label={`Edit section ${focus.section}`}
              >
                Edit
              </button>
              <button
                type="button"
                className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] text-warm-700 hover:bg-white"
                onClick={onDismiss}
                aria-label="Clear section highlight"
                title="Clear section highlight"
              >
                <span aria-hidden="true">×</span>
              </button>
            </div>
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
            <CvMarkdown markdown={selected} highlights={terms} />
          </div>
        ) : null}
      </div>
      {after.trim() ? <CvMarkdown markdown={after} /> : null}
    </div>
  );
}
