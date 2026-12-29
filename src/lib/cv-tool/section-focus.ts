import {
  SECTION_CONTACT,
  SECTION_EDUCATION,
  SECTION_EXPERIENCE,
  SECTION_SKILLS,
  SECTION_SUMMARY,
  SECTION_WHOLE_CV,
} from "./change-groups";
import { conventionalRoleHeadings, cvOutline, isSummaryHeading } from "./cv-structure";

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

function offsetOf(lines: string[], index: number) {
  let offset = 0;
  for (let i = 0; i < index; i++) offset += lines[i].length + 1;
  return offset;
}

function blocksOf(markdown: string): Block[] {
  const blocks: Block[] = [];
  const { lines, nameLine, sections } = cvOutline(markdown);
  const at = (index: number) => Math.min(markdown.length, offsetOf(lines, index));
  if (nameLine <= 0) {
    const end = sections.length ? at(sections[0].start) : markdown.length;
    // An empty CV still has a contact block, as does text above the first section.
    if (end > 0 || !sections.length) blocks.push({ label: SECTION_CONTACT, start: 0, end, level: 1 });
  } else {
    const start = at(nameLine);
    blocks.push({ label: SECTION_CONTACT, start: 0, end: start, level: 1 });
    blocks.push({ label: SECTION_CONTACT, start, end: at(sections[0]?.start ?? lines.length), level: 1 });
  }
  for (const section of sections) {
    blocks.push({ label: section.label, start: at(section.start), end: at(section.bodyEnd), level: 2 });
    for (const role of section.roles) {
      blocks.push({ label: role.label, start: at(role.start), end: at(role.end), level: 3 });
    }
  }
  return blocks;
}

/** Headings that name roles within a slice of the CV. */
function roleHeadingsIn(markdown: string, target: SectionTarget) {
  const { lines, sections } = cvOutline(markdown);
  return sections
    .flatMap((section) => section.roles)
    .flatMap((role) => role.headingLines)
    .filter((index) => {
      const offset = offsetOf(lines, index);
      return offset >= target.start && offset < target.end;
    })
    .map((index) => lines[index].replace(/^#+\s+/, "").replace(/\*\*/g, "").trim());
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
  if (index === -1 && isSummaryHeading(section)) {
    index = blocks.findIndex((block) => block.level === 2 && isSummaryHeading(block.label));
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
  } else if (isSummaryHeading(section)) {
    insert = firstTop;
  } else if (same(section, SECTION_EXPERIENCE)) {
    const next = top.find((block) => !isSummaryHeading(block.label));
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
    const { sectionLevel, roleLevel, companyFirst } = cvOutline(markdown);
    const heading = "#".repeat(sectionLevel);
    if (standard.includes(target.section)) return `${heading} ${target.section}\n\n`;
    const [title, ...rest] = target.section.split(", ");
    if (rest.length) {
      return `${conventionalRoleHeadings(roleLevel, title, rest.join(", "), "", companyFirst).join("\n")}\n\n`;
    }
    return `${heading} ${target.section}\n\n`;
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
  const at = blocks
    .filter((block) => block.start >= before.length && combined.slice(block.start).startsWith(first))
    .sort((a, b) => a.start - b.start || (target.section === SECTION_EXPERIENCE ? a.level - b.level : b.level - a.level))[0];
  if (at && /^#{1,6}\s/.test(first)) return { section: at.label };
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

type LineSpan = { start: number; end: number; text: string };

function plainText(value: string) {
  return value.replace(/\*\*/g, "").replace(/^#+\s+/, "").replace(/^[-•]\s+/, "").trim();
}

function linesIn(markdown: string, target: SectionTarget): LineSpan[] {
  const lines = markdown.split("\n");
  const spans: LineSpan[] = [];
  let offset = 0;
  for (const line of lines) {
    const start = offset;
    const end = start + line.length;
    offset = end + 1;
    if (end <= target.start) continue;
    if (start >= target.end) break;
    if (!line.trim()) continue;
    spans.push({ start, end, text: line });
  }
  return spans;
}

function lineHas(line: LineSpan, phrase: string) {
  const needle = plainText(phrase).toLowerCase();
  if (!needle) return false;
  return plainText(line.text).toLowerCase().includes(needle);
}

function quotesIn(detail: string) {
  return unique([...detail.matchAll(/"([^"]+)"/g)].map((match) => match[1])).sort(
    (a, b) => b.length - a.length,
  );
}

function pickLine(lines: LineSpan[], phrase: string, prefer: "heading" | "bullet" | "any") {
  const matches = lines.filter((line) => lineHas(line, phrase));
  if (!matches.length) return null;
  if (prefer === "heading") {
    const heading = matches.find((line) => /^#{1,6}\s/.test(line.text.trim()));
    if (heading) return heading;
  }
  if (prefer === "bullet") {
    const bullet = matches.find((line) => /^[-•]\s+/.test(line.text.trim()));
    if (bullet) return bullet;
  }
  return matches[0];
}

/**
 * The single heading or bullet a Changes item is about.
 * Edit still uses locateSection, so saving keeps the whole role or section.
 */
export function locateFocusLine(markdown: string, target: SectionTarget, item: FocusItem): SectionTarget {
  if (target.missing) return target;
  const lines = linesIn(markdown, target);
  if (!lines.length) return { ...target, end: target.start };

  const quotes = quotesIn(item.detail);
  const titleItem = /title/i.test(item.id) || /role heading is/i.test(item.detail);
  let chosen: LineSpan | null = null;

  for (const quote of quotes) {
    chosen = pickLine(lines, quote, titleItem ? "heading" : "bullet");
    if (chosen) break;
  }

  if (!chosen && item.id.startsWith("q-metric-")) {
    const bullets = lines.filter((line) => /^[-•]\s+/.test(line.text.trim()));
    chosen = bullets[bullets.length - 1] || null;
  }

  if (!chosen && (item.id === "c-dates" || item.id.startsWith("c-dates-"))) {
    chosen =
      lines.find((line) => {
        DATE.lastIndex = 0;
        const hit = DATE.test(plainText(line.text));
        DATE.lastIndex = 0;
        return hit;
      }) || null;
  }

  if (!chosen && (item.id === "c-contact" || item.id === "q-contact" || item.id === "q-portfolio")) {
    chosen = lines.find((line) => !/^#{1,6}\s/.test(line.text.trim())) || null;
  }

  if (!chosen && item.id.startsWith("c-bold")) {
    chosen =
      lines.find((line) => {
        METRIC.lastIndex = 0;
        const hit = METRIC.test(plainText(line.text));
        METRIC.lastIndex = 0;
        return hit;
      }) || null;
  }

  if (!chosen) {
    chosen = lines.find((line) => /^#{1,6}\s/.test(line.text.trim())) || lines[0];
  }

  return { ...target, start: chosen.start, end: chosen.end, whole: false };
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
      terms.push(...roleHeadingsIn(markdown, target));
    }
  } else if (id === "q-role-count" || id === "j-structure") {
    terms.push(...roleHeadingsIn(markdown, target));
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
    const heading = lines.find((line) => /^#{1,6}\s/.test(line));
    if (heading) terms.push(heading.replace(/^#+\s+/, ""));
  } else if (id.startsWith("q-metric-")) {
    // Point to the role's last bullet, where the user can add an outcome.
    const bullets = lines.filter((line) => /^[-•]\s+/.test(line));
    const last = bullets[bullets.length - 1];
    if (last) terms.push(last.replace(/^[-•]\s+/, ""));
    else {
      terms.push(...roleHeadingsIn(markdown, target));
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
