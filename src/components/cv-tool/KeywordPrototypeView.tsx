"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { JdKeywordText, PriorityTitle } from "@/components/cv-tool/JdKeywordText";
import { keywordKey } from "@/lib/cv-tool/keywords";
import { priorityHighlight, splitKeywordHighlights } from "@/lib/cv-tool/keyword-highlight";
import {
  KEYWORD_PROTOTYPES,
  PROTOTYPE_JD,
  PROTOTYPE_KEYWORDS,
  type KeywordPrototypeSlug,
  type PrototypeKeyword,
} from "@/lib/cv-tool/prototype-sample";

function jdLines(text: string) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function UnderlineKeywordText({ text, keywords }: { text: string; keywords: PrototypeKeyword[] }) {
  return (
    <>
      {splitKeywordHighlights(text, keywords).map((part, index) =>
        part.priority ? (
          <span
            key={index}
            className="font-bold text-charcoal underline decoration-2 underline-offset-2"
            style={{ textDecorationColor: part.priority === 1 ? "var(--tqa-ember)" : "var(--tqa-ink)" }}
          >
            {part.text}
          </span>
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </>
  );
}

function JdBody({
  text,
  keywords,
  mark = "wash",
}: {
  text: string;
  keywords: PrototypeKeyword[];
  mark?: "wash" | "underline" | "plain";
}) {
  const shown = mark === "plain" ? [] : keywords;
  return (
    <div className="jd-review space-y-3 font-reading text-[13px] leading-relaxed text-warm-700">
      {jdLines(text).map((trimmed, index) => {
        const raw = trimmed.startsWith("## ") ? trimmed.slice(3) : trimmed.startsWith("- ") ? trimmed.slice(2) : trimmed;
        const content =
          mark === "plain" ? (
            raw
          ) : mark === "underline" ? (
            <UnderlineKeywordText text={raw} keywords={shown} />
          ) : (
            <JdKeywordText text={raw} keywords={shown} />
          );
        if (trimmed.startsWith("## ")) {
          return (
            <h2 key={index} className="pt-2 font-display text-lg text-ink">
              {content}
            </h2>
          );
        }
        if (index === 0) {
          return (
            <h1 key={index} className="font-display text-[26px] leading-tight text-charcoal">
              {content}
            </h1>
          );
        }
        if (trimmed.startsWith("- ")) {
          return (
            <p key={index} className="pl-4">
              <span className="mr-2">•</span>
              {content}
            </p>
          );
        }
        return <p key={index}>{content}</p>;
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

function LayoutFrame({
  name,
  summary,
  children,
}: {
  name: string;
  summary: string;
  children: ReactNode;
}) {
  return (
    <section className="flex min-h-[36rem] flex-col border border-paper-200 bg-paper-soft/80" data-keyword-layout={name}>
      <div className="border-b border-paper-200 px-3 py-2">
        <p className="eyebrow text-warm-500">Job description</p>
        <h2 className="mt-1 font-display text-xl text-charcoal">{name}</h2>
        <p className="mt-1 max-w-2xl text-sm text-warm-700">{summary}</p>
      </div>
      {children}
    </section>
  );
}

function usePrototypeKeywords() {
  const [keywords, setKeywords] = useState(PROTOTYPE_KEYWORDS);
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

  return { keywords, priority1, priority2, setPriority, remove };
}

function sourceLine(keyword: string) {
  const key = keywordKey(keyword);
  return jdLines(PROTOTYPE_JD).find((line) => keywordKey(line).includes(key)) || keyword;
}

function jdSections() {
  const lines = jdLines(PROTOTYPE_JD);
  const sections: { title: string; lines: string[] }[] = [];
  let current = { title: lines[0] || "Job description", lines: [] as string[] };
  for (const line of lines.slice(1)) {
    if (line.startsWith("## ")) {
      sections.push(current);
      current = { title: line.slice(3), lines: [] };
    } else {
      current.lines.push(line);
    }
  }
  sections.push(current);
  return sections;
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
              Side rail and five alternative layouts, so each option can be compared against the same job description.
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
  const state = usePrototypeKeywords();
  if (!meta) return null;
  if (slug === "side-rail") return <SideRailLayout name={meta.name} summary={meta.summary} {...state} />;
  if (slug === "brief-stack") return <BriefStackLayout name={meta.name} summary={meta.summary} {...state} />;
  if (slug === "quote-board") return <QuoteBoardLayout name={meta.name} summary={meta.summary} {...state} />;
  if (slug === "ink-panel") return <InkPanelLayout name={meta.name} summary={meta.summary} {...state} />;
  if (slug === "bottom-dock") return <BottomDockLayout name={meta.name} summary={meta.summary} {...state} />;
  return <SectionNestLayout name={meta.name} summary={meta.summary} {...state} />;
}

type LayoutState = ReturnType<typeof usePrototypeKeywords> & { name: string; summary: string };

function SideRailLayout({ name, summary, keywords, priority1, priority2, setPriority, remove }: LayoutState) {
  return (
    <LayoutFrame name={name} summary={summary}>
      <div className="grid min-h-0 flex-1 md:grid-cols-[16rem_minmax(0,1fr)]">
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
        <div className="min-h-0 overflow-auto p-4">
          <JdBody text={PROTOTYPE_JD} keywords={keywords} />
        </div>
      </div>
    </LayoutFrame>
  );
}

function BriefStackLayout({ name, summary, keywords, setPriority, remove }: LayoutState) {
  const lines = jdLines(PROTOTYPE_JD);
  return (
    <LayoutFrame name={name} summary={summary}>
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-4">
        <div className="border border-paper-200 bg-paper px-4 py-3">
          <p className="eyebrow text-warm-500">Brief</p>
          <p className="mt-1 font-display text-2xl leading-tight text-charcoal">{lines[0]}</p>
          <p className="mt-1 text-sm text-warm-700">{lines[1]}</p>
        </div>
        <div className="border-y border-paper-200 py-3">
          <p className="eyebrow text-warm-500">Keywords</p>
          <ol className="mt-2 space-y-2">
            {keywords.map((keyword, index) => (
              <li key={keyword.text} className="flex items-baseline gap-3">
                <span className="w-5 font-display text-sm text-warm-500">{index + 1}</span>
                <span className="min-w-0 flex-1 font-display text-base text-charcoal">{keyword.text}</span>
                <span
                  className="text-[11px] font-semibold text-charcoal"
                  style={{ color: keyword.priority === 1 ? "var(--tqa-ember-deep)" : "var(--tqa-ink)" }}
                >
                  Priority {keyword.priority}
                </span>
                <KeywordActions keyword={keyword} onPriority={setPriority} onDelete={remove} />
              </li>
            ))}
          </ol>
        </div>
        <div>
          <p className="eyebrow text-warm-500">Job description</p>
          <div className="mt-2">
            <JdBody text={PROTOTYPE_JD} keywords={keywords} mark="plain" />
          </div>
        </div>
      </div>
    </LayoutFrame>
  );
}

function QuoteBoardLayout({ name, summary, keywords, setPriority, remove }: LayoutState) {
  return (
    <LayoutFrame name={name} summary={summary}>
      <div className="grid flex-1 gap-3 p-3 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <div className="space-y-2">
          <p className="eyebrow text-warm-500">Keywords</p>
          {keywords.map((keyword) => (
            <article
              key={keyword.text}
              className="border border-paper-200 bg-white px-3 py-2"
              style={{ borderLeftWidth: 4, borderLeftColor: priorityHighlight(keyword.priority) }}
            >
              <p className="font-reading text-[13px] leading-relaxed text-warm-700">{sourceLine(keyword.text)}</p>
              <div className="mt-2 flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-charcoal">{keyword.text}</p>
                <KeywordActions keyword={keyword} onPriority={setPriority} onDelete={remove} />
              </div>
            </article>
          ))}
        </div>
        <div className="border border-paper-200 bg-paper p-4">
          <p className="eyebrow text-warm-500">Job description</p>
          <div className="mt-2">
            <JdBody text={PROTOTYPE_JD} keywords={keywords} mark="underline" />
          </div>
        </div>
      </div>
    </LayoutFrame>
  );
}

function InkPanelLayout({ name, summary, keywords, priority1, priority2, setPriority, remove }: LayoutState) {
  const lines = jdLines(PROTOTYPE_JD);
  return (
    <LayoutFrame name={name} summary={summary}>
      <div className="grid min-h-0 flex-1 md:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-h-0 overflow-auto p-4">
          <div className="border-l-4 border-sunrise bg-paper px-4 py-3">
            <p className="eyebrow text-warm-500">Role</p>
            <h3 className="mt-1 font-display text-[26px] leading-tight text-charcoal">{lines[0]}</h3>
            <p className="mt-1 text-sm text-warm-700">{lines[1]}</p>
          </div>
          <div className="mt-4">
            <JdBody text={lines.slice(2).join("\n")} keywords={keywords} />
          </div>
        </div>
        <aside className="bg-ink-deep p-4 text-paper [&_button]:border-paper [&_button]:text-paper">
          <p className="eyebrow text-sunrise-soft">Keywords</p>
          <p className="mt-4 text-xs font-bold tracking-wider2 text-sunrise-soft uppercase">Priority 1</p>
          <ul className="mt-2 space-y-2">
            {priority1.map((keyword) => (
              <li key={keyword.text} className="flex items-center gap-2 text-sm font-semibold">
                <span className="min-w-0 flex-1">{keyword.text}</span>
                <KeywordActions keyword={keyword} onPriority={setPriority} onDelete={remove} />
              </li>
            ))}
          </ul>
          <p className="mt-5 text-xs font-bold tracking-wider2 text-paper-200 uppercase">Priority 2</p>
          <ul className="mt-2 space-y-2">
            {priority2.map((keyword) => (
              <li key={keyword.text} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1">{keyword.text}</span>
                <KeywordActions keyword={keyword} onPriority={setPriority} onDelete={remove} />
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </LayoutFrame>
  );
}

function BottomDockLayout({ name, summary, keywords, priority1, priority2, setPriority, remove }: LayoutState) {
  return (
    <LayoutFrame name={name} summary={summary}>
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-auto px-6 py-5">
          <p className="eyebrow text-warm-500">Job description</p>
          <div className="mt-3 max-w-3xl font-display">
            <JdBody text={PROTOTYPE_JD} keywords={keywords} mark="underline" />
          </div>
        </div>
        <div className="border-t-2 border-charcoal bg-paper px-4 py-3">
          <p className="eyebrow text-warm-500">Keywords</p>
          <div className="mt-2 grid gap-4 md:grid-cols-2">
            {([
              [1, priority1],
              [2, priority2],
            ] as const).map(([priority, list]) => (
              <div key={priority}>
                <p className="text-xs font-semibold text-charcoal">Priority {priority}</p>
                <ul className="mt-1 space-y-1">
                  {list.map((keyword) => (
                    <li key={keyword.text} className="flex items-center gap-2 border-l-2 pl-2 text-sm text-charcoal" style={{ borderColor: priorityHighlight(keyword.priority) }}>
                      <span className="min-w-0 flex-1">{keyword.text}</span>
                      <KeywordActions keyword={keyword} onPriority={setPriority} onDelete={remove} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </LayoutFrame>
  );
}

function SectionNestLayout({ name, summary, keywords, setPriority, remove }: LayoutState) {
  const sections = jdSections();
  return (
    <LayoutFrame name={name} summary={summary}>
      <div className="space-y-3 p-3">
        <p className="eyebrow text-warm-500">Keywords</p>
        {sections.map((section) => {
          const nested = keywords.filter((keyword) =>
            keywordKey(`${section.title} ${section.lines.join(" ")}`).includes(keywordKey(keyword.text)),
          );
          return (
            <article key={section.title} className="border border-paper-200 bg-white p-4">
              <h3 className="font-display text-lg text-ink">{section.title}</h3>
              <div className="mt-2 space-y-2 font-reading text-[13px] leading-relaxed text-warm-700">
                {section.lines.map((line) => (
                  <p key={line}>{line.startsWith("- ") ? `• ${line.slice(2)}` : line}</p>
                ))}
              </div>
              {nested.length ? (
                <ul className="mt-3 space-y-1 border-t border-paper-200 pt-2">
                  {nested.map((keyword) => (
                    <li key={keyword.text} className="flex items-center gap-2 text-sm font-bold text-charcoal">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: priorityHighlight(keyword.priority) }}
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1">{keyword.text}</span>
                      <span className="text-[11px] font-semibold text-warm-700">Priority {keyword.priority}</span>
                      <KeywordActions keyword={keyword} onPriority={setPriority} onDelete={remove} />
                    </li>
                  ))}
                </ul>
              ) : null}
            </article>
          );
        })}
      </div>
    </LayoutFrame>
  );
}
