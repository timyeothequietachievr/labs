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
  let current: CvSection | null = null;
  let inExperience = false;
  for (const line of markdown.split("\n")) {
    const h1 = line.match(/^#\s+(.+)$/);
    const h2 = line.match(/^##\s+(.+)$/);
    const h3 = line.match(/^###\s+(.+)$/);
    if (h1) {
      current = { label: SECTION_CONTACT, lines: [] };
      sections.push(current);
      inExperience = false;
      continue;
    }
    if (h2) {
      const label = h2[1].trim();
      inExperience = label.toLowerCase() === SECTION_EXPERIENCE.toLowerCase();
      current = { label: inExperience ? SECTION_EXPERIENCE : label, lines: [] };
      sections.push(current);
      continue;
    }
    if (h3 && inExperience) {
      const [title, org] = h3[1].split(/\s+—\s+/);
      current = { label: org ? roleLabel(title.trim(), org.trim()) : title.trim(), lines: [] };
      sections.push(current);
      continue;
    }
    current?.lines.push(line);
  }
  return sections;
}

/** Section labels in CV reading order. Summary always follows the contact details, even before a summary exists. */
export function cvSectionOrder(markdown: string): string[] {
  const order: string[] = [];
  for (const { label } of cvSections(markdown)) {
    if (!order.includes(label)) order.push(label);
    if (label === SECTION_CONTACT && !order.includes(SECTION_SUMMARY)) order.push(SECTION_SUMMARY);
  }
  if (!order.includes(SECTION_SUMMARY)) order.unshift(SECTION_SUMMARY);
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
    const index = order.indexOf(section);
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
