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

export function JdKeywordText({ text, keywords }: { text: string; keywords: HighlightKeyword[] }) {
  return (
    <>
      {splitKeywordHighlights(text, keywords).map((part, index) =>
        part.priority ? (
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
