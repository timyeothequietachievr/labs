"use client";

import {
  priorityHighlight,
  splitKeywordHighlights,
  type HighlightKeyword,
} from "@/lib/cv-tool/keyword-highlight";

export function PriorityTitle({ priority }: { priority: 1 | 2 }) {
  return (
    <span
      className="inline-block rounded-[2px] px-1.5 py-0.5 text-sm font-semibold text-charcoal"
      style={{ backgroundColor: priorityHighlight(priority) }}
      data-priority-title={priority}
    >
      Priority {priority}
    </span>
  );
}

export function KeywordPill({
  text,
  priority,
  onRemove,
  inline = false,
}: {
  text: string;
  priority: 1 | 2;
  onRemove: () => void;
  inline?: boolean;
}) {
  return (
    <span
      className={`inline-flex max-w-full min-w-0 items-center gap-0.5 rounded-[14px] py-0.5 pr-0.5 pl-2.5 text-sm font-bold text-charcoal ${
        inline ? "cursor-pointer align-middle [box-decoration-break:clone]" : ""
      }`}
      style={{ backgroundColor: priorityHighlight(priority) }}
      data-keyword-pill={priority}
      data-keyword-priority={inline ? priority : undefined}
      data-keyword-text={inline ? text : undefined}
    >
      <span className="min-w-0 break-words">{text}</span>
      <button
        type="button"
        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-charcoal/70 transition-colors hover:bg-charcoal/10 hover:text-charcoal"
        aria-label={`Delete keyword ${text}`}
        title={`Delete keyword ${text}`}
        data-keyword-remove={inline ? "" : undefined}
        onMouseDown={inline ? (event) => event.preventDefault() : undefined}
        onClick={onRemove}
      >
        ×
      </button>
    </span>
  );
}

export function JdKeywordText({
  text,
  keywords,
  onRemove,
}: {
  text: string;
  keywords: HighlightKeyword[];
  onRemove?: (phrase: string) => void;
}) {
  return (
    <>
      {splitKeywordHighlights(text, keywords).map((part, index) =>
        part.priority && onRemove ? (
          <KeywordPill
            key={index}
            text={part.text}
            priority={part.priority}
            inline
            onRemove={() => onRemove(part.text)}
          />
        ) : part.priority ? (
          <mark
            key={index}
            className="cursor-pointer rounded-[2px] px-0.5 font-bold text-charcoal"
            style={{ backgroundColor: priorityHighlight(part.priority) }}
            data-keyword-priority={part.priority}
          >
            {part.text}
          </mark>
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </>
  );
}
