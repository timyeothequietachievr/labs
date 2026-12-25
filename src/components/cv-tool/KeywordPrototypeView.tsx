"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { JdKeywordText, PriorityTitle } from "@/components/cv-tool/JdKeywordText";
import { priorityHighlight } from "@/lib/cv-tool/keyword-highlight";
import {
  KEYWORD_PROTOTYPES,
  PROTOTYPE_JD,
  PROTOTYPE_KEYWORDS,
  type KeywordPrototypeSlug,
  type PrototypeKeyword,
} from "@/lib/cv-tool/prototype-sample";

function JdBody({ text, keywords }: { text: string; keywords: PrototypeKeyword[] }) {
  return (
    <div className="jd-review space-y-3 font-reading text-[13px] leading-relaxed text-warm-700">
      {text.split("\n").map((line, index) => {
        const trimmed = line.trim();
        if (!trimmed) return null;
        if (trimmed.startsWith("## ")) {
          return (
            <h2 key={index} className="pt-2 font-display text-lg text-ink">
              <JdKeywordText text={trimmed.slice(3)} keywords={keywords} />
            </h2>
          );
        }
        if (index === 0) {
          return (
            <h1 key={index} className="font-display text-[26px] leading-tight text-charcoal">
              <JdKeywordText text={trimmed} keywords={keywords} />
            </h1>
          );
        }
        if (trimmed.startsWith("- ")) {
          return (
            <p key={index} className="pl-4">
              <span className="mr-2">•</span>
              <JdKeywordText text={trimmed.slice(2)} keywords={keywords} />
            </p>
          );
        }
        return (
          <p key={index}>
            <JdKeywordText text={trimmed} keywords={keywords} />
          </p>
        );
      })}
    </div>
  );
}

function KeywordActions({
  keyword,
  onPriority,
  onDelete,
}: {
  keyword: PrototypeKeyword;
  onPriority: (text: string, priority: 1 | 2) => void;
  onDelete: (text: string) => void;
}) {
  return (
    <span className="inline-flex items-center gap-1">
      <button
        type="button"
        className="h-6 rounded-[4px] border border-charcoal px-1.5 text-[11px] font-semibold"
        onClick={() => onPriority(keyword.text, keyword.priority === 1 ? 2 : 1)}
      >
        {keyword.priority === 1 ? "P2" : "P1"}
      </button>
      <button
        type="button"
        className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-warm-500 hover:bg-white hover:text-charcoal"
        aria-label={`Delete keyword ${keyword.text}`}
        onClick={() => onDelete(keyword.text)}
      >
        ×
      </button>
    </span>
  );
}

export function KeywordsPrototypePage() {
  return (
    <div className="labs-shell min-h-screen">
      <header className="border-b border-paper-200 bg-paper-soft/70 px-4 py-3">
        <p className="eyebrow text-warm-500">Quiet Achiever · Labs</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl text-charcoal">Keywords</h1>
            <p className="mt-1 max-w-2xl text-sm text-warm-700">
              Five keyword layouts on one page, so each option can be compared against the same job description.
            </p>
          </div>
          <Link href="/cv-tool/keyword-prototypes" className="text-sm font-semibold underline">
            All prototypes
          </Link>
        </div>
      </header>
      <main className="space-y-6 p-3">
        {KEYWORD_PROTOTYPES.map((prototype) => (
          <KeywordLayoutSection key={prototype.slug} slug={prototype.slug} />
        ))}
      </main>
    </div>
  );
}

function KeywordLayoutSection({ slug }: { slug: KeywordPrototypeSlug }) {
  const meta = KEYWORD_PROTOTYPES.find((item) => item.slug === slug);
  const [keywords, setKeywords] = useState(PROTOTYPE_KEYWORDS);
  const [tab, setTab] = useState<1 | 2>(1);
  const priority1 = useMemo(() => keywords.filter((keyword) => keyword.priority === 1), [keywords]);
  const priority2 = useMemo(() => keywords.filter((keyword) => keyword.priority === 2), [keywords]);

  function setPriority(text: string, priority: 1 | 2) {
    setKeywords((current) =>
      current.map((keyword) => (keyword.text === text ? { ...keyword, priority } : keyword)),
    );
  }

  function remove(text: string) {
    setKeywords((current) => current.filter((keyword) => keyword.text !== text));
  }

  if (!meta) return null;

  return (
    <section className="flex min-h-[36rem] flex-col border border-paper-200 bg-paper-soft/80">
      <div className="border-b border-paper-200 px-3 py-2">
        <p className="eyebrow text-warm-500">Job description</p>
        <h2 className="mt-1 font-display text-xl text-charcoal">{meta.name}</h2>
        <p className="mt-1 max-w-2xl text-sm text-warm-700">{meta.summary}</p>
      </div>

          {slug === "chip-strip" ? (
            <div className="border-b border-paper-200 px-3 py-3">
              <p className="eyebrow text-warm-500">Keywords</p>
              {([1, 2] as const).map((priority) => (
                <div key={priority} className="mt-2">
                  <PriorityTitle priority={priority} />
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {keywords
                      .filter((keyword) => keyword.priority === priority)
                      .map((keyword) => (
                        <span
                          key={keyword.text}
                          className="inline-flex items-center gap-1 rounded-[4px] px-2 py-1 text-xs font-semibold text-charcoal"
                          style={{ backgroundColor: priorityHighlight(priority) }}
                        >
                          {keyword.text}
                          <KeywordActions keyword={keyword} onPriority={setPriority} onDelete={remove} />
                        </span>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {slug === "priority-tabs" ? (
            <div className="border-b border-paper-200 px-3 py-3">
              <div className="flex gap-2">
                {([1, 2] as const).map((priority) => (
                  <button
                    key={priority}
                    type="button"
                    aria-pressed={tab === priority}
                    className={`h-8 rounded-[4px] px-3 text-sm font-semibold text-charcoal ${
                      tab === priority ? "ring-2 ring-charcoal" : "border border-paper-200"
                    }`}
                    style={{ backgroundColor: priorityHighlight(priority) }}
                    onClick={() => setTab(priority)}
                  >
                    <span data-priority-title={priority}>
                      Priority {priority} · {(priority === 1 ? priority1 : priority2).length}
                    </span>
                  </button>
                ))}
              </div>
              <ul className="mt-3 space-y-1">
                {(tab === 1 ? priority1 : priority2).map((keyword) => (
                  <li key={keyword.text} className="flex items-center gap-2 text-sm font-bold text-charcoal">
                    <span className="min-w-0 flex-1">{keyword.text}</span>
                    <KeywordActions keyword={keyword} onPriority={setPriority} onDelete={remove} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {slug === "ledger" ? (
            <div className="border-b border-paper-200 px-3 py-3">
              <p className="eyebrow text-warm-500">Keywords</p>
              <div className="mt-2 grid gap-x-6 md:grid-cols-2">
                {keywords.map((keyword) => (
                  <div
                    key={keyword.text}
                    className="flex items-center gap-2 border-b border-paper-200 py-1.5 text-sm"
                  >
                    <span className="min-w-0 flex-1 font-bold text-charcoal">{keyword.text}</span>
                    <PriorityTitle priority={keyword.priority} />
                    <KeywordActions keyword={keyword} onPriority={setPriority} onDelete={remove} />
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div className={`grid min-h-0 flex-1 ${slug === "side-rail" || slug === "reading-margin" ? "md:grid-cols-[16rem_minmax(0,1fr)]" : ""}`}>
            {slug === "side-rail" ? (
              <aside className="border-b border-paper-200 p-3 md:border-r md:border-b-0">
                <p className="eyebrow text-warm-500">Keywords</p>
                <p className="mt-3">
                  <PriorityTitle priority={1} />
                </p>
                <ul className="mt-1 space-y-1">
                  {priority1.map((keyword) => (
                    <li key={keyword.text} className="flex items-center gap-1 text-sm font-bold text-charcoal">
                      <span className="min-w-0 flex-1">{keyword.text}</span>
                      <KeywordActions keyword={keyword} onPriority={setPriority} onDelete={remove} />
                    </li>
                  ))}
                </ul>
                <p className="mt-4">
                  <PriorityTitle priority={2} />
                </p>
                <ul className="mt-1 space-y-1">
                  {priority2.map((keyword) => (
                    <li key={keyword.text} className="flex items-center gap-1 text-sm font-bold text-charcoal">
                      <span className="min-w-0 flex-1">{keyword.text}</span>
                      <KeywordActions keyword={keyword} onPriority={setPriority} onDelete={remove} />
                    </li>
                  ))}
                </ul>
              </aside>
            ) : null}

            {slug === "reading-margin" ? (
              <aside className="border-b border-paper-200 p-3 md:order-2 md:border-b-0 md:border-l">
                <p className="eyebrow text-warm-500">Keywords</p>
                <ul className="mt-3 space-y-2">
                  {keywords.map((keyword) => (
                    <li key={keyword.text} className="border-l-2 pl-2" style={{ borderColor: priorityHighlight(keyword.priority) }}>
                      <p className="text-sm font-bold text-charcoal">{keyword.text}</p>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <PriorityTitle priority={keyword.priority} />
                        <KeywordActions keyword={keyword} onPriority={setPriority} onDelete={remove} />
                      </div>
                    </li>
                  ))}
                </ul>
              </aside>
            ) : null}

            <div className={`min-h-0 overflow-auto p-4 ${slug === "reading-margin" ? "md:order-1" : ""}`}>
              <JdBody text={PROTOTYPE_JD} keywords={keywords} />
            </div>
          </div>
    </section>
  );
}
