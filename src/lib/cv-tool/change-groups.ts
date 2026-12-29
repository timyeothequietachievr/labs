import { cvOutline, isSummaryHeading } from "./cv-structure";
import type { ChangeBucket, ChangeItem, QuestionItem, RuleSource } from "./types";

export const SECTION_CONTACT = "Contact details";
export const SECTION_SUMMARY = "Summary";
export const SECTION_EXPERIENCE = "Experience";
export const SECTION_SKILLS = "Skills";
export const SECTION_EDUCATION = "Education";
export const SECTION_WHOLE_CV = "Whole CV and formatting";

export type ChangesFilter = "all" | "check" | "done" | "answer";

export const CHANGES_FILTERS: { value: ChangesFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "check", label: "Check these" },
  { value: "done", label: "Done for you" },
  { value: "answer", label: "Need to answer" },
];

export function isChangesFilter(value: unknown): value is ChangesFilter {
  return value === "all" || value === "check" || value === "done" || value === "answer";
}

export function roleLabel(title: string, org: string) {
  return title ? `${title}, ${org}` : org;
}

export type CvSection = { label: string; lines: string[] };

export function cvSections(markdown: string): CvSection[] {
  const sections: CvSection[] = [];
  const { lines, nameLine, headerEnd, sections: outline } = cvOutline(markdown);
  if (nameLine >= 0) sections.push({ label: SECTION_CONTACT, lines: lines.slice(nameLine + 1, headerEnd) });
  for (const section of outline) {
    sections.push({ label: section.label, lines: lines.slice(section.start + (section.explicit ? 1 : 0), section.bodyEnd) });
    for (const role of section.roles) {
      const body = lines
        .slice(role.start, role.end)
        .filter((_, offset) => !role.headingLines.includes(role.start + offset));
      sections.push({ label: role.label, lines: body });
    }
  }
  return sections;
}

/** Section labels in CV reading order. Summary always follows the contact details, even before a summary exists. */
export function cvSectionOrder(markdown: string): string[] {
  const order: string[] = [];
  const labels = cvSections(markdown).map((section) => section.label);
  const summary = labels.find((label) => isSummaryHeading(label)) || SECTION_SUMMARY;
  for (const label of labels) {
    if (!order.includes(label)) order.push(label);
    if (label === SECTION_CONTACT && !order.includes(summary)) order.push(summary);
  }
  if (!order.includes(summary)) order.unshift(summary);
  return order;
}

const LEGACY_CHANGES: Record<string, { section: string; bucket: ChangeBucket }> = {
  "c-clean": { section: SECTION_WHOLE_CV, bucket: "done" },
  "c-order": { section: SECTION_EXPERIENCE, bucket: "done" },
  "c-single": { section: SECTION_WHOLE_CV, bucket: "done" },
  "c-group": { section: SECTION_EXPERIENCE, bucket: "check" },
  "c-bold": { section: SECTION_WHOLE_CV, bucket: "done" },
  "c-edu": { section: SECTION_EDUCATION, bucket: "done" },
  "c-contact": { section: SECTION_CONTACT, bucket: "done" },
  "c-dup": { section: SECTION_WHOLE_CV, bucket: "check" },
  "j-bold": { section: SECTION_WHOLE_CV, bucket: "done" },
  "j-structure": { section: SECTION_WHOLE_CV, bucket: "done" },
};

const LEGACY_QUESTIONS: Record<string, string> = {
  "q-summary": SECTION_SUMMARY,
  "q-portfolio": SECTION_CONTACT,
  "q-contact": SECTION_CONTACT,
  "q-roles": SECTION_EXPERIENCE,
  "q-role-count": SECTION_EXPERIENCE,
};

function changeSection(item: ChangeItem) {
  return item.section || LEGACY_CHANGES[item.id]?.section || SECTION_WHOLE_CV;
}

function changeBucket(item: ChangeItem): ChangeBucket {
  return item.bucket || LEGACY_CHANGES[item.id]?.bucket || "done";
}

function questionSection(item: QuestionItem) {
  if (item.section) return item.section;
  if (LEGACY_QUESTIONS[item.id]) return LEGACY_QUESTIONS[item.id];
  if (item.id.startsWith("q-metric-")) return item.question.split(":")[0].trim();
  if (item.id.startsWith("q-gap-")) return SECTION_SKILLS;
  return SECTION_WHOLE_CV;
}

export type GroupedQuestion = { id: string; number: number; text: string; source: RuleSource };
export type GroupedChange = { id: string; label: string; detail: string; source: RuleSource };

export type ChangeGroup = {
  section: string;
  answer: GroupedQuestion[];
  check: GroupedChange[];
  done: GroupedChange[];
};

export function groupChanges(markdown: string, changes: ChangeItem[], questions: QuestionItem[]) {
  const groups = new Map<string, ChangeGroup>();
  const group = (section: string) => {
    let found = groups.get(section);
    if (!found) {
      found = { section, answer: [], check: [], done: [] };
      groups.set(section, found);
    }
    return found;
  };

  for (const item of changes) {
    const entry = { id: item.id, label: item.label, detail: item.detail, source: item.source };
    group(changeSection(item))[changeBucket(item)].push(entry);
  }
  for (const item of questions) {
    group(questionSection(item)).answer.push({ id: item.id, number: 0, text: item.question, source: item.source });
  }

  const order = cvSectionOrder(markdown);
  const rank = (section: string) => {
    if (section === SECTION_WHOLE_CV) return Number.MAX_SAFE_INTEGER;
    let index = order.indexOf(section);
    const clean = (value: string) => value.replace(/\*\*/g, "").toLowerCase();
    if (index === -1) index = order.findIndex((label) => clean(label) === clean(section));
    if (index === -1 && isSummaryHeading(section)) index = order.findIndex((label) => isSummaryHeading(label));
    return index === -1 ? order.length : index;
  };
  const sorted = [...groups.values()].sort((a, b) => rank(a.section) - rank(b.section));

  let number = 0;
  for (const item of sorted) {
    for (const question of item.answer) question.number = ++number;
  }

  return {
    groups: sorted,
    counts: {
      all: changes.length + questions.length,
      check: sorted.reduce((sum, item) => sum + item.check.length, 0),
      done: sorted.reduce((sum, item) => sum + item.done.length, 0),
      answer: questions.length,
    } satisfies Record<ChangesFilter, number>,
  };
}
