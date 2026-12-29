"use client";

import { useMemo } from "react";
import {
  CHANGES_FILTERS,
  groupChanges,
  type ChangeBulletGroup,
  type ChangeGroup,
  type ChangesFilter,
  type GroupedChange,
} from "@/lib/cv-tool/change-groups";
import type { FocusItem } from "@/lib/cv-tool/section-focus";
import type { ChangeItem, QuestionItem } from "@/lib/cv-tool/types";

type Navigation = {
  onSelect?: (item: FocusItem) => void;
  selectedId?: string;
};

function cardClass(navigation: Navigation, id: string, done: boolean) {
  const selected = navigation.selectedId === id;
  const colors = done
    ? selected
      ? "border-green-600 bg-green-100 ring-1 ring-green-600"
      : "border-green-300 bg-green-50 hover:border-green-600"
    : selected
      ? "border-red-600 bg-red-100 ring-1 ring-red-600"
      : "border-red-300 bg-red-50 hover:border-red-600";
  return `border p-2 ${colors}${navigation.onSelect ? " cursor-pointer transition-colors" : ""}`;
}

function CardContent({
  item,
  navigation,
  children,
}: {
  item: FocusItem;
  navigation: Navigation;
  children: React.ReactNode;
}) {
  if (!navigation.onSelect) return <>{children}</>;
  return (
    <button
      type="button"
      className={`block w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-2 ${
        item.bucket === "done" ? "focus-visible:outline-green-700" : "focus-visible:outline-red-700"
      }`}
      aria-pressed={navigation.selectedId === item.id}
      title={`Show ${item.section} in the CV`}
    >
      {children}
    </button>
  );
}

function ConfirmButton({ id, onConfirm }: { id: string; onConfirm?: (id: string) => void }) {
  if (!onConfirm) return null;
  return (
    <button
      type="button"
      className="mt-1.5 text-xs font-semibold text-charcoal underline hover:text-ember"
      onClick={(event) => {
        event.stopPropagation();
        onConfirm(id);
      }}
      data-confirm-id={id}
    >
      Mark as reviewed
    </button>
  );
}

function ChangeCard({
  item,
  section,
  bucket,
  navigation,
  onConfirm,
}: {
  item: GroupedChange;
  section: string;
  bucket: "check" | "done";
  navigation: Navigation;
  onConfirm?: (id: string) => void;
}) {
  const focus = { id: item.id, section, detail: item.detail, bucket };
  return (
    <li
      className={cardClass(navigation, item.id, bucket === "done")}
      data-change-id={item.id}
      onClick={(event) => {
        if (event.detail !== 0 && window.getSelection()?.toString()) return;
        navigation.onSelect?.(focus);
      }}
    >
      <CardContent item={focus} navigation={navigation}>
        <span
          className={`block text-[11px] font-bold tracking-wide ${item.source === "jobbie" ? "uppercase" : ""} ${bucket === "done" ? "text-green-800" : "text-red-800"}`}
          data-heuristic={item.heuristic}
        >
          {item.heuristic}
        </span>
        <span className="block text-sm font-semibold text-charcoal">{item.label}</span>
        <span className="block text-xs text-warm-700">{item.detail}</span>
      </CardContent>
      <ConfirmButton id={item.id} onConfirm={onConfirm} />
    </li>
  );
}

function Subgroup({
  title,
  tone,
  count,
  children,
}: {
  title: string;
  tone: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <div data-subgroup={title}>
      <p className={`flex items-center gap-1.5 text-[11px] font-bold tracking-wide uppercase ${tone}`}>
        {title}
        <span className="font-semibold text-warm-500 tabular-nums">{count}</span>
      </p>
      <ul className="mt-1 space-y-1.5">{children}</ul>
    </div>
  );
}

function bucketVisible(
  group: { answer: { length: number }; check: { length: number }; done: { length: number } },
  filter: ChangesFilter,
) {
  const showAnswer = (filter === "all" || filter === "answer") && group.answer.length > 0;
  const showCheck = (filter === "all" || filter === "check") && group.check.length > 0;
  const showDone = (filter === "all" || filter === "done") && group.done.length > 0;
  return { showAnswer, showCheck, showDone, any: showAnswer || showCheck || showDone };
}

function BucketLists({
  group,
  section,
  filter,
  onConfirm,
  navigation,
}: {
  group: ChangeBulletGroup | ChangeGroup;
  section: string;
  filter: ChangesFilter;
  onConfirm?: (id: string) => void;
  navigation: Navigation;
}) {
  const { showAnswer, showCheck, showDone } = bucketVisible(group, filter);
  return (
    <>
      {showAnswer ? (
        <Subgroup title="Needs your answer" tone="text-red-800" count={group.answer.length}>
          {group.answer.map((item) => {
            const focus = { id: item.id, section, detail: item.text, bucket: "answer" as const };
            return (
              <li
                key={item.id}
                className={`flex gap-2 ${cardClass(navigation, item.id, false)}`}
                data-question-id={item.id}
                onClick={(event) => {
                  if (event.detail !== 0 && window.getSelection()?.toString()) return;
                  navigation.onSelect?.(focus);
                }}
              >
                <span className="font-display text-sm font-semibold text-red-800 tabular-nums">{item.number}.</span>
                <div className="min-w-0 flex-1">
                  <CardContent item={focus} navigation={navigation}>
                    <span
                      className={`block text-[11px] font-bold tracking-wide text-red-800 ${item.source === "jobbie" ? "uppercase" : ""}`}
                      data-heuristic={item.heuristic}
                    >
                      {item.heuristic}
                    </span>
                    <span className="block text-sm text-warm-700">{item.text}</span>
                  </CardContent>
                  <ConfirmButton id={item.id} onConfirm={onConfirm} />
                </div>
              </li>
            );
          })}
        </Subgroup>
      ) : null}
      {showCheck ? (
        <Subgroup title="Check these" tone="text-red-800" count={group.check.length}>
          {group.check.map((item) => (
            <ChangeCard key={item.id} item={item} section={section} bucket="check" navigation={navigation} onConfirm={onConfirm} />
          ))}
        </Subgroup>
      ) : null}
      {showDone ? (
        <Subgroup title="Done for you" tone="text-green-800" count={group.done.length}>
          {group.done.map((item) => (
            <ChangeCard key={item.id} item={item} section={section} bucket="done" navigation={navigation} />
          ))}
        </Subgroup>
      ) : null}
    </>
  );
}

function GroupView({
  group,
  filter,
  onConfirm,
  navigation,
}: {
  group: ChangeGroup;
  filter: ChangesFilter;
  onConfirm?: (id: string) => void;
  navigation: Navigation;
}) {
  const roleVisible = bucketVisible(group, filter).any;
  const bullets = group.bullets.filter((bullet) => bucketVisible(bullet, filter).any);
  if (!roleVisible && bullets.length === 0) return null;
  return (
    <section className="border-t border-paper-200 pt-3 first:border-t-0 first:pt-0" data-change-group={group.section}>
      <h3 className="font-display text-[15px] leading-snug font-semibold text-charcoal">{group.section}</h3>
      <div className="mt-2 space-y-3">
        {roleVisible ? (
          <BucketLists group={group} section={group.section} filter={filter} onConfirm={onConfirm} navigation={navigation} />
        ) : null}
        {bullets.map((bullet) => (
          <div key={bullet.label} className="space-y-2" data-bullet-group={bullet.label}>
            <h4 className="text-[13px] font-semibold text-charcoal">{bullet.label}</h4>
            <BucketLists group={bullet} section={group.section} filter={filter} onConfirm={onConfirm} navigation={navigation} />
          </div>
        ))}
      </div>
    </section>
  );
}

export function ChangesFilterControl({
  filter,
  counts,
  onFilter,
}: {
  filter: ChangesFilter;
  counts: Record<ChangesFilter, number>;
  onFilter: (filter: ChangesFilter) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Filter changes"
      className="grid grid-cols-4 gap-0.5 rounded-[6px] border border-paper-200 bg-paper-100 p-0.5"
    >
      {CHANGES_FILTERS.map((option) => {
        const selected = option.value === filter;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            data-filter={option.value}
            onClick={() => onFilter(option.value)}
            className={`flex min-w-0 flex-col items-center justify-center rounded-[4px] px-1 py-1 text-center leading-tight transition-colors ${
              option.value === "done"
                ? selected
                  ? "bg-green-100 text-green-800 shadow-sm ring-1 ring-green-600"
                  : "text-green-800 hover:bg-green-50"
                : option.value === "check" || option.value === "answer"
                  ? selected
                    ? "bg-red-100 text-red-800 shadow-sm ring-1 ring-red-600"
                    : "text-red-800 hover:bg-red-50"
                  : selected
                    ? "bg-white text-charcoal shadow-sm ring-1 ring-paper-200"
                    : "text-warm-700 hover:bg-white/60 hover:text-charcoal"
            }`}
          >
            <span className="text-[11px] font-semibold">{option.label}</span>
            <span className={`text-[10px] tabular-nums ${
                option.value === "done"
                  ? "text-green-800"
                  : option.value === "check" || option.value === "answer"
                    ? "text-red-800"
                    : selected
                      ? "text-charcoal"
                      : "text-warm-500"
              }`}>
              {counts[option.value]}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function useChangeGroups(markdown: string, changes: ChangeItem[], questions: QuestionItem[]) {
  return useMemo(() => groupChanges(markdown, changes, questions), [markdown, changes, questions]);
}

export function ChangesList({
  groups,
  counts,
  filter,
  onConfirm,
  onSelect,
  selectedId,
  emptyMessage = "Run the baseline to see changes and questions.",
}: {
  groups: ChangeGroup[];
  counts: Record<ChangesFilter, number>;
  filter: ChangesFilter;
  onConfirm?: (id: string) => void;
  onSelect?: (item: FocusItem) => void;
  selectedId?: string;
  emptyMessage?: string;
}) {
  if (counts.all === 0) {
    return <p className="text-sm text-warm-500">{emptyMessage}</p>;
  }
  if (counts[filter] === 0) {
    return <p className="text-sm text-warm-500">Nothing in this filter.</p>;
  }
  return (
    <div className="space-y-3" data-changes-list>
      {groups.map((group) => (
        <GroupView key={group.section} group={group} filter={filter} onConfirm={onConfirm} navigation={{ onSelect, selectedId }} />
      ))}
    </div>
  );
}
