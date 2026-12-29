import { changeEyebrow } from "./change-heuristic";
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

export type GroupedQuestion = { id: string; number: number; text: string; source: RuleSource; heuristic: string };
export type GroupedChange = { id: string; label: string; detail: string; source: RuleSource; heuristic: string };

export type ChangeBulletGroup = {
  label: string;
  answer: GroupedQuestion[];
  check: GroupedChange[];
  done: GroupedChange[];
};

export type ChangeGroup = {
  section: string;
  answer: GroupedQuestion[];
  check: GroupedChange[];
  done: GroupedChange[];
  bullets: ChangeBulletGroup[];
};

function plainLine(line: string) {
  return line.replace(/\*\*/g, "").replace(/^[-•]\s+/, "").trim();
}

/** Project lead-in of a bullet, the words before the first colon. */
export function bulletLeadIn(line: string) {
  const match = plainLine(line).match(/^([^:]{2,70}):\s+\S/);
  if (!match || /https?/i.test(match[1])) return "";
  return match[1].trim();
}

/** Title and leadership lines describe the role, so their items stay at the role level. */
function roleLevelLeadIn(lead: string) {
  return /^(?:led team\b|leading\b)/i.test(lead);
}

function roleLeadIns(markdown: string) {
  const byRole = new Map<string, string[]>();
  for (const section of cvOutline(markdown).sections) {
    for (const role of section.roles) {
      const leads: string[] = [];
      for (const line of role.body) {
        if (!/^[-•]\s+/.test(line.trim())) continue;
        const lead = bulletLeadIn(line);
        if (lead && !roleLevelLeadIn(lead) && !leads.includes(lead)) leads.push(lead);
      }
      if (leads.length) byRole.set(role.label, leads);
    }
  }
  return byRole;
}

function bulletFor(text: string, leads: string[]) {
  const lower = text.toLowerCase();
  let best = "";
  for (const lead of leads) {
    if (lower.includes(lead.toLowerCase()) && lead.length > best.length) best = lead;
  }
  return best;
}

function sameLabel(a: string, b: string) {
  return a.replace(/\*\*/g, "").trim().toLowerCase() === b.replace(/\*\*/g, "").trim().toLowerCase();
}

/**
 * Label for a highlighted bullet: each open issue numbered, then its heuristic name,
 * joined with " | ". Question numbers match the Changes drawer. Done items are not open.
 * A role-level item that names this bullet is included.
 */
export function bulletIssueLabel(
  markdown: string,
  changes: ChangeItem[],
  questions: QuestionItem[],
  section: string,
  line: string,
) {
  if (!/^[-•]\s+/.test(line.trim())) return "";
  const lead = bulletLeadIn(line);
  if (!lead) return "";
  const group = groupChanges(markdown, changes, questions).groups.find(
    (item) => item.section === section || sameLabel(item.section, section),
  );
  if (!group) return "";
  const bullet = group.bullets.find((item) => sameLabel(item.label, lead));
  const namesLead = (text: string) => text.toLowerCase().includes(lead.toLowerCase());
  const open = [
    ...(bullet?.answer || []),
    ...group.answer.filter((item) => namesLead(item.text)),
    ...(bullet?.check || []),
    ...group.check.filter((item) => namesLead(`${item.label} ${item.detail}`)),
  ];
  const seen = new Set<string>();
  const issues = open.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
  if (!issues.length) return "0";
  return issues
    .flatMap((item, index) => {
      const name = item.heuristic.trim();
      if (!name) return [];
      const number = "number" in item && item.number > 0 ? item.number : index + 1;
      return [`${number}. ${name}`];
    })
    .join(" | ");
}

export function groupChanges(markdown: string, changes: ChangeItem[], questions: QuestionItem[]) {
  const groups = new Map<string, ChangeGroup>();
  const group = (section: string) => {
    let found = groups.get(section);
    if (!found) {
      found = { section, answer: [], check: [], done: [], bullets: [] };
      groups.set(section, found);
    }
    return found;
  };

  for (const item of changes) {
    const bucket = changeBucket(item);
    const entry = {
      id: item.id,
      label: item.label,
      detail: item.detail,
      source: item.source,
      heuristic: changeEyebrow(item.source, item.id, `${item.label} ${item.detail}`, bucket),
    };
    group(changeSection(item))[bucket].push(entry);
  }
  for (const item of questions) {
    group(questionSection(item)).answer.push({
      id: item.id,
      number: 0,
      text: item.question,
      source: item.source,
      heuristic: changeEyebrow(item.source, item.id, item.question, "answer"),
    });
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
  const leadsByRole = roleLeadIns(markdown);

  for (const item of sorted) {
    const leads =
      leadsByRole.get(item.section) ||
      [...leadsByRole.entries()].find(([label]) => label.toLowerCase() === item.section.toLowerCase())?.[1] ||
      [];
    if (!leads.length) continue;
    const bullets = new Map<string, ChangeBulletGroup>();
    const bullet = (label: string) => {
      let found = bullets.get(label);
      if (!found) {
        found = { label, answer: [], check: [], done: [] };
        bullets.set(label, found);
      }
      return found;
    };
    const take = <T,>(list: T[], text: (entry: T) => string, place: (group: ChangeBulletGroup, entry: T) => void) => {
      const kept: T[] = [];
      for (const entry of list) {
        const label = bulletFor(text(entry), leads);
        if (label) place(bullet(label), entry);
        else kept.push(entry);
      }
      return kept;
    };
    item.answer = take(item.answer, (entry) => entry.text, (group, entry) => group.answer.push(entry));
    item.check = take(item.check, (entry) => `${entry.label} ${entry.detail}`, (group, entry) => group.check.push(entry));
    item.done = take(item.done, (entry) => `${entry.label} ${entry.detail}`, (group, entry) => group.done.push(entry));
    item.bullets = leads.map((label) => bullets.get(label)).filter((group): group is ChangeBulletGroup => Boolean(group));
  }

  let number = 0;
  for (const item of sorted) {
    for (const question of item.answer) question.number = ++number;
    for (const bullet of item.bullets) {
      for (const question of bullet.answer) question.number = ++number;
    }
  }

  return {
    groups: sorted,
    counts: {
      all: changes.length + questions.length,
      check: sorted.reduce(
        (sum, item) => sum + item.check.length + item.bullets.reduce((inner, bullet) => inner + bullet.check.length, 0),
        0,
      ),
      done: sorted.reduce(
        (sum, item) => sum + item.done.length + item.bullets.reduce((inner, bullet) => inner + bullet.done.length, 0),
        0,
      ),
      answer: questions.length,
    } satisfies Record<ChangesFilter, number>,
  };
}
