import {
  roleLabel,
  SECTION_CONTACT,
  SECTION_EDUCATION,
  SECTION_EXPERIENCE,
  SECTION_SKILLS,
  SECTION_SUMMARY,
  SECTION_WHOLE_CV,
} from "./change-groups";

export type FocusItem = {
  id: string;
  section: string;
  detail: string;
  bucket?: "check" | "done" | "answer";
};

export type SectionTarget = {
  section: string;
  start: number;
  end: number;
  missing: boolean;
  whole: boolean;
};

type Block = { label: string; start: number; end: number; level: number };

const METRIC =
  /(\d+(?:\.\d+)?%|\d+\+|\$\d[\d,.]*\+?|\b\d+\s+to\s+\d+\b|\b\d+\s+(?:designers?|direct reports|government agencies|UXers)\b)/gi;
const DATE =
  /(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+)?\d{4}\s*[-–—]\s*(?:(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+)?\d{4}|present|current)/gi;

function blocksOf(markdown: string): Block[] {
  const blocks: Block[] = [];
  let inExperience = false;
  let offset = 0;
  const lines = markdown.split("\n");
  lines.forEach((raw, index) => {
    const line = raw.replace(/\r$/, "");
    const h1 = line.match(/^#\s+(.+)$/);
    const h2 = line.match(/^##\s+(.+)$/);
    const h3 = line.match(/^###\s+(.+)$/);
    let label: string | null = null;
    let level = 0;
    if (h1) {
      label = SECTION_CONTACT;
      level = 1;
      inExperience = false;
    } else if (h2) {
      const name = h2[1].trim();
      inExperience = name.toLowerCase() === SECTION_EXPERIENCE.toLowerCase();
      label = inExperience ? SECTION_EXPERIENCE : name;
      level = 2;
    } else if (h3 && inExperience) {
      const [title, org] = h3[1].split(/\s+—\s+/);
      label = org ? roleLabel(title.trim(), org.trim()) : title.trim();
      level = 3;
    } else if (index === 0) {
      label = SECTION_CONTACT;
      level = 1;
    }
    if (label !== null) {
      const previous = blocks[blocks.length - 1];
      if (previous) previous.end = offset;
      blocks.push({ label, start: offset, end: markdown.length, level });
    }
    offset += raw.length + 1;
  });
  return blocks;
}

function same(a: string, b: string) {
  return a.replace(/\*\*/g, "").trim().toLowerCase() === b.replace(/\*\*/g, "").trim().toLowerCase();
}

function isRoleItem(id: string) {
  return /^(q-metric-|c-dates-|c-group-|c-bold-)/.test(id);
}

export function locateSection(markdown: string, section: string, id = ""): SectionTarget {
  if (section === SECTION_WHOLE_CV) {
    return { section, start: 0, end: markdown.length, missing: false, whole: true };
  }
  const blocks = blocksOf(markdown);
  const endOfTopLevel = (index: number) => {
    for (let i = index + 1; i < blocks.length; i++) {
      if (blocks[i].level !== 3) return blocks[i].start;
    }
    return markdown.length;
  };

  let index = blocks.findIndex((block) => block.label === section);
  if (index === -1) index = blocks.findIndex((block) => same(block.label, section));
  if (index === -1 && same(section, SECTION_SUMMARY)) {
    index = blocks.findIndex((block) => same(block.label, "Professional summary"));
  }
  if (index !== -1) {
    const block = blocks[index];
    const end = block.level === 2 && block.label === SECTION_EXPERIENCE ? endOfTopLevel(index) : block.end;
    return { section, start: block.start, end, missing: false, whole: false };
  }

  const top = blocks.map((block, i) => ({ ...block, i })).filter((block) => block.level === 2);
  const firstTop = top[0]?.start ?? markdown.length;
  const education = top.find((block) => same(block.label, SECTION_EDUCATION));
  const experience = top.find((block) => block.label === SECTION_EXPERIENCE);
  let insert = markdown.length;

  if (same(section, SECTION_CONTACT)) {
    insert = 0;
  } else if (same(section, SECTION_SUMMARY)) {
    insert = firstTop;
  } else if (same(section, SECTION_EXPERIENCE)) {
    const next = top.find(
      (block) => !same(block.label, SECTION_SUMMARY) && !same(block.label, "Professional summary"),
    );
    insert = next?.start ?? markdown.length;
  } else if (same(section, SECTION_EDUCATION)) {
    insert = markdown.length;
  } else if (experience && isRoleItem(id)) {
    insert = endOfTopLevel(experience.i);
  } else if (same(section, SECTION_SKILLS)) {
    insert = education?.start ?? markdown.length;
  } else {
    insert = education?.start ?? markdown.length;
  }
  return { section, start: insert, end: insert, missing: true, whole: false };
}

export function sectionDraft(markdown: string, target: SectionTarget): string {
  if (target.missing) {
    const standard = [SECTION_SUMMARY, SECTION_EXPERIENCE, SECTION_SKILLS, SECTION_EDUCATION];
    if (target.section === SECTION_CONTACT) return "";
    if (standard.includes(target.section)) return `## ${target.section}\n\n`;
    const [title, org] = target.section.split(", ");
    if (org) return `### ${title} — ${org}\n\n`;
    return `## ${target.section}\n\n`;
  }
  return markdown
    .slice(target.start, target.end)
    .replace(/^(?:[ \t]*\r?\n)+/, "")
    .replace(/(?:\r?\n[ \t]*)+$/, "");
}

export function replaceSection(markdown: string, target: SectionTarget, draft: string): string {
  const before = markdown.slice(0, target.start);
  const after = markdown.slice(target.end);
  const original = markdown.slice(target.start, target.end);
  const text = draft.replace(/\r/g, "");
  if (!target.missing && text === sectionDraft(markdown, target)) return markdown;

  const content = text.replace(/^(?:[ \t]*\n)+/, "").replace(/(?:\n[ \t]*)+$/, "");
  if (target.missing) {
    if (!content.trim()) return markdown;
    const prefix = !before ? "" : before.endsWith("\n\n") ? before : before.endsWith("\n") ? `${before}\n` : `${before}\n\n`;
    const suffix = !after ? (markdown.endsWith("\n") ? "\n" : "") : `\n\n${after}`;
    return `${prefix}${content}${suffix}`;
  }

  if (!content.trim()) {
    if (!before) return after;
    if (!after) return before.replace(/\n+$/, markdown.endsWith("\n") ? "\n" : "");
    return `${before}${after}`;
  }
  const leading = original.match(/^(?:[ \t]*\r?\n)+/)?.[0] || "";
  const trailing = original.match(/(?:\r?\n[ \t]*)+$/)?.[0] || "";
  return `${before}${leading}${content}${trailing}${after}`;
}

/** Finds the section again after a section edit, including when its heading was renamed. */
export function locateEditedSection(
  markdown: string,
  target: SectionTarget,
  combined: string,
  draft: string,
): { section: string } {
  const before = markdown.slice(0, target.start);
  const first = draft.replace(/\r/g, "").split("\n").find((line) => line.trim()) || "";
  const blocks = blocksOf(combined);
  const at = blocks.find((block) => block.start >= before.length && combined.slice(block.start).startsWith(first));
  if (at && /^#{1,3}\s/.test(first)) return { section: at.label };
  if (target.whole) return { section: SECTION_WHOLE_CV };
  return { section: target.section };
}

function unique(values: string[]) {
  const seen = new Set<string>();
  return values
    .map((value) => value.trim())
    .filter((value) => {
      const key = value.toLowerCase();
      if (!value || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

export function focusTerms(markdown: string, target: SectionTarget, item: FocusItem): string[] {
  if (target.missing) return [];
  const text = markdown.slice(target.start, target.end).replace(/\*\*/g, "").replace(/\r/g, "");
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const { id, detail } = item;
  const terms: string[] = [];

  if (id.startsWith("q-gap-")) {
    const quoted = detail.match(/"([^"]+)"/)?.[1];
    return quoted && text.toLowerCase().includes(quoted.toLowerCase()) ? [quoted] : [];
  }

  if (id.startsWith("c-bold")) {
    terms.push(...(text.match(METRIC) || []));
  } else if (id.startsWith("c-group")) {
    for (const line of lines) {
      const project = line.replace(/^[-•]\s*/, "").match(/^([^:]{2,70}):\s+\S/);
      if (project && !/https?/i.test(project[1])) terms.push(`${project[1]}:`);
    }
  } else if (id.startsWith("j-bold")) {
    const done = detail.match(/^Bolded:\s*(.*?)\.\s+The wording/);
    if (done) terms.push(...done[1].split(", "));
  } else if (id === "c-contact" || id === "q-contact" || id === "q-portfolio") {
    for (const line of lines) {
      if (!line.startsWith("#")) terms.push(line);
    }
  } else if (id === "c-order" || id.startsWith("c-dates")) {
    terms.push(...(text.match(DATE) || []));
    if (id.startsWith("c-dates") && !terms.length) {
      const heading = lines.find((line) => line.startsWith("### "));
      if (heading) terms.push(heading.slice(4));
    }
  } else if (id === "q-role-count" || id === "j-structure") {
    for (const line of lines) {
      if (line.startsWith("### ")) terms.push(line.slice(4));
    }
    terms.push(...(text.match(DATE) || []));
  } else if (id.startsWith("c-dup")) {
    const counts = new Map<string, number>();
    for (const raw of markdown.replace(/\*\*/g, "").split("\n")) {
      const line = raw.trim().replace(/^[-•]\s*/, "");
      if (line.length > 40) counts.set(line.toLowerCase(), (counts.get(line.toLowerCase()) || 0) + 1);
    }
    for (const line of lines) {
      const content = line.replace(/^[-•]\s*/, "");
      if ((counts.get(content.toLowerCase()) || 0) > 1) terms.push(content);
    }
  } else if (id === "c-edu") {
    const heading = lines.find((line) => line.startsWith("## "));
    if (heading) terms.push(heading.slice(3));
  } else if (id.startsWith("q-metric-")) {
    // Point to the role's last bullet, where the user can add an outcome.
    const bullets = lines.filter((line) => /^[-•]\s+/.test(line));
    const last = bullets[bullets.length - 1];
    if (last) terms.push(last.replace(/^[-•]\s+/, ""));
    else {
      const heading = lines.find((line) => line.startsWith("### "));
      if (heading) terms.push(heading.slice(4));
    }
  } else if (id === "q-fact") {
    terms.push(...(detail.match(/\d+(?:\.\d+)?%?\+?/g) || []));
  } else if (id === "c-single") {
    for (const line of lines) {
      if (/^\|.*\|$/.test(line)) terms.push(line);
    }
  }

  for (const match of detail.matchAll(/"([^"]+)"/g)) {
    const quoted = match[1].replace(/\*\*/g, "").replace(/^#+\s*/, "").trim();
    if (quoted && quoted !== "**") terms.push(quoted);
  }

  const lower = text.toLowerCase();
  return unique(terms).filter((term) => lower.includes(term.toLowerCase()));
}
