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
}: {
  text: string;
  priority: 1 | 2;
  onRemove: () => void;
}) {
  return (
    <span
      className="inline-flex min-w-0 items-center gap-0.5 rounded-[14px] py-0.5 pr-0.5 pl-2.5 text-sm font-bold text-charcoal"
      style={{ backgroundColor: priorityHighlight(priority) }}
      data-keyword-pill={priority}
    >
      <span className="min-w-0 break-words">{text}</span>
      <button
        type="button"
        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-charcoal/70 transition-colors hover:bg-charcoal/10 hover:text-charcoal"
        aria-label={`Delete keyword ${text}`}
        title={`Delete keyword ${text}`}
        onClick={onRemove}
      >
        ×
      </button>
    </span>
  );
}

// The × stays glued to the last word so a wrapping pill never leaves it alone on a line.
function leadingWords(text: string) {
  return text.slice(0, text.search(/\S+\s*$/));
}

function lastWord(text: string) {
  return text.slice(text.search(/\S+\s*$/));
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
          <mark
            key={index}
            className="cursor-pointer rounded-[10px] py-px pr-0.5 pl-1.5 font-bold text-charcoal [box-decoration-break:clone]"
            style={{ backgroundColor: priorityHighlight(part.priority) }}
            data-keyword-priority={part.priority}
            data-keyword-text={part.text}
          >
            {leadingWords(part.text)}
            <span className="whitespace-nowrap">
              {lastWord(part.text)}
              <button
                type="button"
                className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full align-[-2px] text-xs leading-none font-semibold text-charcoal/70 select-none hover:bg-charcoal/15 hover:text-charcoal"
                aria-label={`Delete keyword ${part.text}`}
                title={`Delete keyword ${part.text}`}
                data-keyword-remove
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onRemove(part.text)}
              >
                ×
              </button>
            </span>
          </mark>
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
