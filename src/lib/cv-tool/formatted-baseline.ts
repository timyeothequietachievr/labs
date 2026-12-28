import {
  roleLabel,
  SECTION_CONTACT,
  SECTION_EDUCATION,
  SECTION_EXPERIENCE,
  SECTION_SUMMARY,
  SECTION_WHOLE_CV,
} from "./change-groups";
import { dateSortKey, normalizeUrl } from "./text";
import type { BaselineResult, ChangeItem, QuestionItem } from "./types";

const POINT =
  String.raw`(?:(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+)?(?:19|20)\d{2}`;
const RANGE = String.raw`${POINT}\s*(?:[-–—]|\bto\b)\s*(?:${POINT}|present|current|now|ongoing)(?:\s*\([^)]*\))?`;

export const FORMATTED_METRIC =
  /(\d+(?:\.\d+)?%|\d+\+|\$\d[\d,.]*\+?|\b\d+\s+to\s+\d+\b|\b\d+\s+(?:designers?|direct reports|government agencies|UXers)\b)/gi;

type Node = { level: number; title: string; content: string[] };
type Role = { org: string; title: string; dates: string; body: string[] };
type Section = { title: string; lines: string[]; roles?: Role[]; intro?: string[] };

export function stripEmphasis(value: string) {
  return value
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1")
    .replace(/(^|[^\p{L}\p{N}_])_([^_\n]+)_(?=$|[^\p{L}\p{N}_])/gu, "$1$2")
    .replace(/<\/?u>/g, "")
    .trim();
}

function key(value: string) {
  return stripEmphasis(value).toLowerCase().replace(/:$/, "").replace(/\s+/g, " ").trim();
}

type Kind = "experience" | "education" | "summary" | "other";

function sectionKind(title: string): Kind | null {
  const k = key(title);
  if (/^(?:(?:work|working|professional|relevant|career|employment)\s+)?(?:experience|employment|employment history|work history|career history)(?:\s*\(.*\))?$/.test(k)) {
    return "experience";
  }
  if (/^(?:education|education\s+(?:and|&)\s+.+|academic background|qualifications|education and training)$/.test(k)) {
    return "education";
  }
  if (/^(?:(?:professional|career|executive)\s+)?(?:summary|profile)$|^about(?: me)?$/.test(k)) {
    return "summary";
  }
  if (
    /^(?:skills|core skills|key skills|technical skills|expertise|competencies|core competencies|tools|software(?: and os)?|languages|writing|author|public speaking|speaking|projects|selected projects|certifications|certificates|awards|awards and recognition|publications|volunteering|volunteer experience|interests|references|achievements|portfolio|case studies|contact|contact details|additional information|professional development|training|memberships|activities|what motivates me\??)$/.test(k)
  ) {
    return "other";
  }
  return null;
}

export function isDateRange(value: string) {
  const v = stripEmphasis(value).replace(/^\(|\)$/g, "").trim();
  return new RegExp(`^${RANGE}$`, "i").test(v);
}

function splitDated(value: string): { text: string; dates: string } | null {
  const v = stripEmphasis(value);
  if (isDateRange(v)) return { text: "", dates: v.replace(/^\(|\)$/g, "").trim() };
  const m = v.match(new RegExp(String.raw`^(.+?)\s*(?:[—–|,:]|-|\()\s*(${RANGE})\s*\)?$`, "i"));
  if (!m) return null;
  return { text: m[1].trim(), dates: m[2].trim() };
}

function firstContent(node: Node) {
  return node.content.findIndex((line) => line.trim());
}

function roleDates(node: Node): { text: string; dates: string; consumed: number } | null {
  const inTitle = splitDated(node.title);
  if (inTitle && inTitle.text) return { ...inTitle, consumed: -1 };
  const index = firstContent(node);
  if (index >= 0 && isDateRange(node.content[index])) {
    return {
      text: stripEmphasis(node.title),
      dates: stripEmphasis(node.content[index]).replace(/^\(|\)$/g, "").trim(),
      consumed: index,
    };
  }
  return null;
}

const SUBHEADING =
  /^(?:responsibilities|key responsibilities|achievements|key achievements|highlights|selected highlights|projects|selected projects|impact|results|outcomes|learnings|duties|overview|accomplishments|key accomplishments)$/i;

function parseNodes(raw: string): Node[] {
  const nodes: Node[] = [{ level: 0, title: "", content: [] }];
  let fence = false;
  for (const line of raw.replace(/\r/g, "").split("\n")) {
    if (/^\s*```/.test(line)) fence = !fence;
    const heading = !fence ? line.match(/^(#{1,6})\s+(.+?)\s*$/) : null;
    if (/^\s*#{1,6}\s*$/.test(line) && !fence) continue;
    if (heading) {
      nodes.push({ level: heading[1].length, title: heading[2].trim(), content: [] });
    } else {
      nodes[nodes.length - 1].content.push(line.replace(/\s+$/, ""));
    }
  }
  return nodes;
}

function descendants(nodes: Node[], index: number): number {
  let end = index + 1;
  while (end < nodes.length && nodes[end].level > nodes[index].level) end++;
  return end;
}

function hasRole(nodes: Node[], index: number, end = descendants(nodes, index)) {
  for (let i = index; i < end; i++) {
    if (!SUBHEADING.test(key(nodes[i].title)) && roleDates(nodes[i])) return true;
  }
  return false;
}

export function boldUnformattedMetrics(line: string): string {
  if (/^\s*#{1,6}\s/.test(line) || isDateRange(line)) return line;
  return line
    .split(/(\*\*[^*]+\*\*|~~[^~]+~~|`[^`]+`|\[[^\]]+\]\([^)]+\)|https?:\/\/\S+)/g)
    .map((part, index) =>
      index % 2 === 1 ? part : part.replace(FORMATTED_METRIC, (match) => `**${match}**`),
    )
    .join("");
}

function isList(line: string) {
  return /^\s*(?:[-*+•]|\d+[.)])\s+/.test(line);
}

function tidy(lines: string[]): string[] {
  const out: string[] = [];
  const normalized = lines.map((raw) => raw.replace(/^(\s*)[*+•]\s+/, "$1- ").replace(/\s+$/, ""));
  for (let i = 0; i < normalized.length; i++) {
    const line = normalized[i];
    if (!line.trim()) {
      const next = normalized.slice(i + 1).find((item) => item.trim());
      const previous = out[out.length - 1];
      if (previous && next && isList(previous) && isList(next)) continue;
      if (previous && previous !== "") out.push("");
      continue;
    }
    const previous = out[out.length - 1];
    if (previous && previous !== "") {
      const bothList = isList(previous) && isList(line);
      const bothTable = previous.trim().startsWith("|") && line.trim().startsWith("|");
      if (!bothList && !bothTable) out.push("");
    }
    out.push(boldUnformattedMetrics(line));
  }
  while (out.length && !out[out.length - 1]) out.pop();
  return out;
}

function splitRoleTitle(text: string): { title: string; org: string } {
  const parts = text.split(/\s+[—–|]\s+|\s+at\s+|\s+@\s+/i);
  if (parts.length >= 2) {
    return { title: parts[0].trim(), org: parts.slice(1).join(" — ").trim() };
  }
  return { title: text.trim(), org: "" };
}

/** Read roles from a group of employer/role headings. */
function readExperience(nodes: Node[], start: number, end: number) {
  const roles: Role[] = [];
  const intro: string[] = [];
  let current: Role | null = null;
  let employer: { name: string; level: number } | null = null;
  let roleLevel = 0;

  for (let i = start; i < end; i++) {
    const node = nodes[i];
    if (employer && node.level <= employer.level) employer = null;
    const dated = SUBHEADING.test(key(node.title)) ? null : roleDates(node);
    const childEnd = descendants(nodes, i);
    const childHasRole = hasRole(nodes, i + 1, Math.min(childEnd, end));

    if (!dated && childHasRole) {
      employer = { name: stripEmphasis(node.title), level: node.level };
      current = null;
      intro.push(...node.content);
      continue;
    }

    if (!dated && current && node.level > roleLevel) {
      current.body.push("", `${"#".repeat(Math.min(6, 4 + node.level - roleLevel - 1))} ${node.title}`, ...node.content);
      continue;
    }

    // An experience section can also contain roles without dates.
    const combined = splitRoleTitle(stripEmphasis(node.title));
    if (!dated && !combined.org && !employer) {
      employer = { name: stripEmphasis(node.title), level: node.level };
      current = null;
      // Keep an undated heading and its content if no child role exists.
      current = { org: stripEmphasis(node.title), title: "", dates: "", body: [...node.content] };
      roles.push(current);
      employer = null;
      roleLevel = node.level;
      continue;
    }

    const text = dated ? dated.text : stripEmphasis(node.title);
    const body = node.content.filter((_, index) => !dated || index !== dated.consumed);
    let title = text;
    let org = employer?.name || "";
    if (!employer) {
      const split = splitRoleTitle(text);
      title = split.title;
      org = split.org;
    }
    current = { org: org || title, title: org ? title : "", dates: dated?.dates || "", body };
    roles.push(current);
    roleLevel = node.level;
  }
  return { roles, intro };
}

function extractHeader(lines: string[]) {
  const text = lines.join("\n");
  const plain = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1");
  const email = plain.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || "";
  const phoneMatch = plain.match(
    /(?:\+\d[\d\s().-]{7,}\d|(?:^|[\s|:,])(0\d(?:[\s.-]?\d){8,9}))(?=$|[\s|,.;])/,
  );
  const phone = phoneMatch ? (phoneMatch[1] || phoneMatch[0]).replace(/\s+/g, " ").trim() : "";

  const urls: string[] = [];
  const urlPattern =
    /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|https?:\/\/[^\s)|<>]+|(?<![@\w/])www\.[^\s)|<>]+/gi;
  for (const match of text.matchAll(urlPattern)) {
    const url = normalizeUrl(match[2] || match[0]);
    if (!urls.includes(url)) urls.push(url);
  }

  const remaining: string[] = [];
  for (const line of lines) {
    if (/^#{1,6}\s/.test(line)) {
      remaining.push(line);
      continue;
    }
    let rest = line.replace(urlPattern, "");
    if (/^\s*Portfolio:\s*\(password protected in the source CV\)\s*$/i.test(rest)) continue;
    if (email) {
      rest = rest.replace(new RegExp(`\\[?${email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\]?\\(mailto:[^)]+\\)`, "gi"), "");
      rest = rest.split(email).join("");
    }
    if (phone) rest = rest.split(phone).join("");
    rest = rest
      .replace(/(?:^|[|\s])(?:Email|Phone|LinkedIn|Portfolio|Writing|Site|Website|Web):\s*(?=$|\|)/gi, " ")
      .replace(/\*\*\s*\*\*/g, "")
      .replace(/(?:\s*\|\s*)+/g, " | ")
      .replace(/^\s*[|,;·•-]\s*|\s*[|,;·•-]\s*$/g, "")
      .trim();
    if (rest) remaining.push(rest);
  }

  const contacts: string[] = [];
  if (phone) contacts.push(`Phone: ${phone}`);
  if (email) contacts.push(`Email: ${email}`);
  for (const url of urls) {
    const label = /linkedin\.com/i.test(url)
      ? "LinkedIn"
      : /medium\.com/i.test(url)
        ? "Writing"
        : /tumblr|portfolio|behance|dribbble/i.test(url)
          ? "Portfolio"
          : "Site";
    const protectedPortfolio =
      label === "Portfolio" &&
      lines.some((line) => line.includes(url) && line.includes("(password protected in the source CV)"));
    contacts.push(`${label}: ${url}${protectedPortfolio ? " (password protected in the source CV)" : ""}`);
  }
  return { email, phone, contacts, remaining };
}

export function hasMarkdownHeadings(raw: string) {
  return (raw.match(/^#{1,6}\s+\S/gm) || []).length >= 2;
}

/** Build a baseline from a CV that already uses Markdown headings. */
export function buildFormattedBaseline(raw: string): BaselineResult | null {
  if (!hasMarkdownHeadings(raw)) return null;
  const nodes = parseNodes(raw);
  const preamble = nodes[0].content.filter((line) => line.trim());

  let index = 1;
  let name = "";
  const header: string[] = [...preamble];
  if (nodes[index] && !sectionKind(nodes[index].title) && !roleDates(nodes[index])) {
    name = stripEmphasis(nodes[index].title);
    header.push(...nodes[index].content);
    index++;
  }

  // A professional headline directly below the name belongs to the header.
  while (index < nodes.length) {
    const node = nodes[index];
    if (sectionKind(node.title) || hasRole(nodes, index)) break;
    if (node.level <= (nodes[1]?.level || 1)) break;
    header.push("", `**${stripEmphasis(node.title)}**`, "", ...node.content);
    index++;
  }

  const sections: Section[] = [];
  let experience: Section | null = null;
  const getExperience = () => {
    if (!experience) {
      experience = { title: SECTION_EXPERIENCE, lines: [], roles: [], intro: [] };
      sections.push(experience);
    }
    return experience;
  };

  while (index < nodes.length) {
    const node = nodes[index];
    const kind = sectionKind(node.title);
    const end = descendants(nodes, index);

    if (kind === "experience") {
      const exp = getExperience();
      const parsed = readExperience(nodes, index + 1, end);
      exp.roles!.push(...parsed.roles);
      exp.intro!.push(...node.content, ...parsed.intro);
      index = end;
      continue;
    }

    if (!kind && hasRole(nodes, index, end)) {
      const exp = getExperience();
      const parsed = readExperience(nodes, index, end);
      exp.roles!.push(...parsed.roles);
      exp.intro!.push(...parsed.intro);
      index = end;
      continue;
    }

    const title =
      kind === "education"
        ? SECTION_EDUCATION
        : kind === "summary"
          ? SECTION_SUMMARY
          : kind === "other"
            ? stripEmphasis(node.title)
            : node.title;
    const lines = [...node.content];
    for (let j = index + 1; j < end; j++) {
      const child = nodes[j];
      const level = Math.min(6, 2 + child.level - node.level);
      lines.push("", `${"#".repeat(level)} ${child.title}`, ...child.content);
    }
    sections.push({ title, lines });
    index = end;
  }

  const roles: Role[] = (experience as Section | null)?.roles || [];
  const changes: ChangeItem[] = [];
  const questions: QuestionItem[] = [];

  if (!name) name = "Candidate";
  const contact = extractHeader(header);

  // Preserve the original order of roles at the same employer when their dates are equal.
  const originalRoles = [...roles];
  if (roles.length && roles.every((role) => role.dates)) {
    roles.sort((a, b) => dateSortKey(b.dates) - dateSortKey(a.dates));
  }
  const reordered = roles.some((role, i) => role !== originalRoles[i]);

  // Keep education after experience and skills, as in the existing baseline.
  const education = sections.filter((section) => section.title === SECTION_EDUCATION);
  const ordered = [...sections.filter((section) => section.title !== SECTION_EDUCATION), ...education];
  const movedEducation =
    education.length > 0 && sections[sections.length - 1]?.title !== SECTION_EDUCATION;

  const out: string[] = [`# ${name}`];
  const headerRest = tidy(contact.remaining);
  if (headerRest.length) out.push("", ...headerRest);
  if (contact.contacts.length) out.push("", contact.contacts.join("  \n"));

  for (const section of ordered) {
    out.push("", `## ${section.title}`);
    if (section.roles) {
      const intro = tidy(section.intro || []);
      if (intro.length) out.push("", ...intro);
      for (const role of section.roles) {
        out.push("", role.title ? `### ${role.title} — ${role.org}` : `### ${role.org}`);
        if (role.dates) out.push(role.dates);
        const body = tidy(role.body);
        if (body.length) out.push("", ...body);
      }
    } else {
      const body = tidy(section.lines);
      if (body.length) out.push("", ...body);
    }
  }

  const markdown = `${out.join("\n").replace(/\n{3,}/g, "\n\n").trim()}\n`;

  changes.push({
    id: "c-single",
    label: "Kept the source CV's headings and formatting",
    detail: "Organised the existing headings, lists, and emphasis into a single-column baseline. No facts were added.",
    source: "tim",
    section: SECTION_WHOLE_CV,
    bucket: "done",
  });

  if (contact.contacts.length) {
    changes.push({
      id: "c-contact",
      label: "Wrote contact details and URLs in full",
      detail: "Printed email, phone, and URLs from the source so the baseline works on paper.",
      source: "tim",
      section: SECTION_CONTACT,
      bucket: "done",
    });
  }

  if (roles.length) {
    changes.push({
      id: "c-order",
      label: reordered ? "Reordered experience newest first" : "Split experience into roles using its headings",
      detail: `Kept ${roles.length} ${roles.length === 1 ? "role" : "roles"} with the employer, title, and dates from the source.`,
      source: "tim",
      section: SECTION_EXPERIENCE,
      bucket: "done",
    });
  } else {
    questions.push({
      id: "q-roles",
      question:
        "I could not reliably split this CV into roles. Confirm the employer, title, and dates for each role.",
      source: "tim",
      section: SECTION_EXPERIENCE,
    });
  }

  if (movedEducation) {
    changes.push({
      id: "c-edu",
      label: "Moved education to the bottom",
      detail: "Kept the education facts from the source and placed them after experience and skills.",
      source: "tim",
      section: SECTION_EDUCATION,
      bucket: "done",
    });
  }

  roles.forEach((role, i) => {
    const label = roleLabel(role.title, role.org);
    const body = role.body.join("\n");
    const metrics = new RegExp(FORMATTED_METRIC.source, "i").test(body);
    if (metrics) {
      if (role.body.some((line) => boldUnformattedMetrics(line) !== line)) {
        changes.push({
          id: `c-bold-${i}`,
          label: "Bolded metrics already in the source",
          detail: "Bold marks numbers that already appear in this role. No new metrics were added.",
          source: "tim",
          section: label,
          bucket: "done",
        });
      }
    } else if (role.body.some((line) => line.trim())) {
      questions.push({
        id: `q-metric-${i}`,
        question: `${label}: what impact, scale, or outcome can you confirm for this role? The source does not state a number, so the baseline does not add one.`,
        source: "tim",
        section: label,
      });
    }
  });

  if (!sections.some((section) => section.title === SECTION_SUMMARY && section.lines.some((line) => line.trim()))) {
    questions.push({
      id: "q-summary",
      question:
        "The source CV has no professional summary. Should the baseline stay without one, or do you want to supply a summary in your own words?",
      source: "tim",
      section: SECTION_SUMMARY,
    });
  }
  if (!contact.phone || !contact.email) {
    questions.push({
      id: "q-contact",
      question: "Confirm the phone number and email that should appear on the baseline.",
      source: "tim",
      section: SECTION_CONTACT,
    });
  }
  if (/password/i.test(header.join("\n"))) {
    questions.push({
      id: "q-portfolio",
      question:
        "The source marks a portfolio URL as password protected. Which public case-study URL should the baseline use?",
      source: "tim",
      section: SECTION_CONTACT,
    });
  }

  return {
    markdown,
    changes,
    questions,
    rejected: [
      "Did not add a professional summary, AI skills, or job-description keywords that are absent from the source CV.",
    ],
  };
}
