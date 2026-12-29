"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { compareCvs, type CompareItem, type CompareKind, type CompareLine } from "@/lib/cv-tool/compare";
import { CvMarkdown } from "@/lib/cv-tool/markdown";

type Comparison = "original-baseline" | "baseline-tailored";

const OPTIONS: Array<{ id: Comparison; left: string; right: string }> = [
  { id: "original-baseline", left: "CV: Original", right: "CV: Baseline edits" },
  { id: "baseline-tailored", left: "CV: Baseline edits", right: "CV: Tailored to JD" },
];

const ADDED = "rounded-[2px] bg-[#d9ecd0] text-charcoal";
const DELETED = "mx-0.5 rounded-[2px] bg-ember-100 px-0.5 text-ember-deep line-through decoration-ember";
const FORMAT = "rounded-[2px] bg-[#dce8f7] text-charcoal";
const MOVED = "rounded-[2px] bg-[#e8e3f5] text-charcoal";

function Line({ kind, marker, children }: { kind: CompareKind; marker?: string; children: ReactNode }) {
  switch (kind) {
    case "h1":
      return <h1 className="mb-3 font-display text-[28px] font-bold leading-tight text-charcoal">{children}</h1>;
    case "h2":
      return <h2 className="mb-2 mt-6 font-display text-xl font-bold text-ink">{children}</h2>;
    case "h3":
      return <h3 className="mb-1 mt-4 font-reading text-[16px] font-bold text-charcoal">{children}</h3>;
    case "h4":
      return <h4 className="mb-1 mt-3 font-reading text-[15px] font-bold text-charcoal">{children}</h4>;
    case "bullet":
      return (
        <div className="my-1 flex gap-2 pl-1 font-reading text-[15px] leading-relaxed text-warm-700">
          <span aria-hidden="true">{marker || "•"}</span>
          <div className="min-w-0 flex-1">{children}</div>
        </div>
      );
    default:
      return <p className="my-1 font-reading text-[15px] leading-relaxed text-warm-700">{children}</p>;
  }
}

function RemovedLine({ line }: { line: CompareLine }) {
  return (
    <div
      data-compare="removed-line"
      className="my-2 flex flex-wrap items-baseline gap-x-2 rounded-[4px] border border-dashed border-ember-400 bg-ember-100/60 px-2.5 py-1.5"
    >
      <span className="text-xs font-bold uppercase tracking-wide text-ember-deep">Removed</span>
      <del className="font-reading text-[15px] leading-relaxed text-ember-deep">{line.text}</del>
    </div>
  );
}

function ComparedLine({ item }: { item: Extract<CompareItem, { type: "line" }> }) {
  const changed = item.notes.length > 0 || item.segments.some((segment) => segment.type !== "same");
  return (
    <div
      data-compare={changed ? "changed-line" : "unchanged-line"}
      className={item.moved ? "my-1 rounded-[4px] bg-[#e8e3f5]/60 px-1" : undefined}
    >
      <Line kind={item.kind} marker={item.marker}>
        {item.segments.map((segment, index) => {
          let content: ReactNode = segment.text;
          if (segment.bold) content = <strong className="font-bold text-charcoal">{content}</strong>;
          const formats = (segment.format || "").split(" ");
          if (formats.includes("italic")) content = <em>{content}</em>;
          if (formats.includes("strike")) content = <s>{content}</s>;
          if (formats.includes("underline") || formats.includes("link")) content = <u>{content}</u>;
          if (formats.includes("code")) content = <code>{content}</code>;
          if (segment.type === "added") {
            return (
              <ins key={index} data-compare="added" className={`${ADDED} no-underline`} title="Added">
                {content}
              </ins>
            );
          }
          if (segment.type === "deleted") {
            return (
              <del key={index} data-compare="deleted" className={DELETED} title="Removed">
                <span className="sr-only">Removed: </span>
                {segment.text}
              </del>
            );
          }
          if (segment.type === "format" || segment.type === "moved") {
            return (
              <mark
                key={index}
                data-compare={segment.type}
                className={segment.type === "moved" ? MOVED : FORMAT}
                title={segment.title}
              >
                {content}
              </mark>
            );
          }
          return <span key={index}>{content}</span>;
        })}
        {item.notes.length ? (
          <span className="ml-2 inline-flex flex-wrap gap-1 align-middle">
            {item.notes.map((note) => (
              <span
                key={note}
                className={`rounded-full px-1.5 py-0.5 font-sans text-[11px] font-semibold leading-none ${
                  note === "Added"
                    ? ADDED
                    : note === "Moved"
                      ? MOVED
                      : FORMAT
                }`}
              >
                {note}
              </span>
            ))}
          </span>
        ) : null}
      </Line>
    </div>
  );
}

export function CvCompareModal({
  original,
  baseline,
  tailored,
  hasUnsavedEdits,
  onClose,
}: {
  original: string;
  baseline: string;
  tailored: string;
  hasUnsavedEdits: boolean;
  onClose: () => void;
}) {
  const [comparison, setComparison] = useState<Comparison>("baseline-tailored");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const leftRef = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!dialog.open) dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);

  const option = OPTIONS.find((entry) => entry.id === comparison)!;
  const left = comparison === "original-baseline" ? original : baseline;
  const right = comparison === "original-baseline" ? baseline : tailored;
  const available = Boolean(left.trim() && right.trim());
  const diff = useMemo(
    () => (available ? compareCvs(left, right) : null),
    [available, left, right],
  );

  function select(next: Comparison) {
    setComparison(next);
    leftRef.current?.scrollTo({ top: 0 });
    rightRef.current?.scrollTo({ top: 0 });
  }

  const total = diff ? diff.changed + diff.removed : 0;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="cv-compare-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none border-0 bg-paper p-0 text-warm-700 backdrop:bg-charcoal/50"
    >
      <div className="flex h-full min-h-0 flex-col">
        <header className="shrink-0 border-b border-paper-200 bg-paper-soft px-4 py-3 md:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="cv-compare-title" className="font-display text-2xl text-charcoal">
              Compare CV versions
            </h2>
            <div
              role="group"
              aria-label="CV versions to compare"
              className="flex flex-wrap gap-0.5 rounded-[6px] border border-paper-200 bg-paper p-0.5"
            >
              {OPTIONS.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  aria-pressed={comparison === entry.id}
                  onClick={() => select(entry.id)}
                  className={`rounded-[4px] px-3 py-1.5 text-sm font-semibold ${
                    comparison === entry.id
                      ? "bg-white text-charcoal shadow-sm ring-1 ring-paper-200"
                      : "text-warm-700 hover:bg-white/60"
                  }`}
                >
                  {entry.left} → {entry.right}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-[4px] border border-charcoal px-3 text-sm font-semibold text-charcoal hover:bg-white"
            >
              Close
            </button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-warm-700">
            <span className="font-semibold text-charcoal" aria-live="polite">
              {diff
                ? total
                  ? `${diff.changed} changed ${diff.changed === 1 ? "line" : "lines"} · ${diff.removed} removed ${diff.removed === 1 ? "line" : "lines"}`
                  : left.replace(/\r/g, "").trim() === right.replace(/\r/g, "").trim()
                    ? "These versions are identical."
                    : "These versions differ only in blank lines or trailing spaces."
                : "Both versions are needed to compare them."}
            </span>
            <span className="flex items-center gap-1.5">
              <ins className={`${ADDED} px-1.5 no-underline`}>Added text</ins>
            </span>
            <span className="flex items-center gap-1.5">
              <del className={`${DELETED} px-1.5`}>Removed text</del>
            </span>
            <span>
              <mark className={`${FORMAT} px-1.5`}>Formatting changed</mark>
            </span>
            <span>
              <mark className={`${MOVED} px-1.5`}>Moved</mark>
            </span>
            {hasUnsavedEdits ? (
              <span className="font-semibold text-ember-deep">
                Showing saved versions. Save your current edit to include it.
              </span>
            ) : null}
          </div>
        </header>

        <div className="grid min-h-0 flex-1 grid-rows-2 gap-3 overflow-hidden p-3 md:grid-cols-2 md:grid-rows-1">
          <section aria-label={`Left: ${option.left}`} className="flex min-h-0 min-w-0 flex-col border border-paper-200 bg-paper-soft">
            <div className="shrink-0 border-b border-paper-200 px-4 py-2 md:px-6">
              <h3 className="eyebrow normal-case tracking-normal text-warm-700">{option.left}</h3>
            </div>
            <div ref={leftRef} className="min-h-0 flex-1 overflow-auto break-words px-4 py-4 md:px-6">
              <div className="mx-auto max-w-3xl">
                {left.trim() ? (
                  <CvMarkdown markdown={left} />
                ) : (
                  <p className="text-sm text-warm-700">{option.left} is empty.</p>
                )}
              </div>
            </div>
          </section>

          <section aria-label={`Right: ${option.right}`} className="flex min-h-0 min-w-0 flex-col border border-paper-200 bg-white">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-paper-200 px-4 py-2 md:px-6">
              <h3 className="eyebrow normal-case tracking-normal text-warm-700">{option.right}</h3>
              <span className="text-xs text-warm-700">Differences from {option.left}</span>
            </div>
            <div ref={rightRef} className="min-h-0 flex-1 overflow-auto break-words px-4 py-4 md:px-6">
              <div className="mx-auto max-w-3xl">
                {diff ? (
                  diff.items.map((item, index) =>
                    item.type === "deleted" ? (
                      <RemovedLine key={index} line={item.line} />
                    ) : (
                      <ComparedLine key={index} item={item} />
                    ),
                  )
                ) : right.trim() ? (
                  <CvMarkdown markdown={right} />
                ) : (
                  <p className="text-sm text-warm-700">
                    {comparison === "baseline-tailored"
                      ? "Tailor from baseline to create CV: Tailored to JD."
                      : "Run baseline to create CV: Baseline edits."}
                  </p>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </dialog>
  );
}
