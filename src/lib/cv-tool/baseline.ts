import {
  cvSections,
  roleLabel,
  SECTION_CONTACT,
  SECTION_EDUCATION,
  SECTION_EXPERIENCE,
  SECTION_SUMMARY,
  SECTION_WHOLE_CV,
} from "./change-groups";
import type { BaselineResult, ChangeItem, QuestionItem } from "./types";
import { cleanExtractedText, dateSortKey, normalizeUrl } from "./text";
import { conventionalRoleHeadings, cvOutline, headingKey, isSummaryHeading, titleLeaning } from "./cv-structure";
import { buildFormattedBaseline } from "./formatted-baseline";
import { boldSource, carryBoldToMarkdown, hasBold } from "./inline-emphasis";

type Role = {
  org: string;
  title: string;
  dates: string;
  body: string[];
};

const DATE_CORE =
  String.raw`(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{4}|\d{4}`;
const DATE_LINE = new RegExp(
  String.raw`^\(?\s*(?:${DATE_CORE})\s*[-–—]\s*(?:(?:${DATE_CORE})|present|current)(?:\s*,\s*(?:${DATE_CORE})\s*[-–—]\s*(?:(?:${DATE_CORE})|present|current))*\s*\)?$`,
  "i",
);

const SECTION = new Set([
  "summary",
  "professional summary",
  "experience",
  "experience (cont'd)",
  "education",
  "expertise",
  "expertise (cont'd)",
  "skills",
  "software and os",
  "languages",
  "author",
  "public speaking",
]);

const SKILL_HEADINGS = [
  "user experience and design",
  "leadership, operations and management",
  "design communication and facilitation",
  "team culture, environment and management",
  "mediums",
  "designops",
  "people growth and development",
  "traditional/remote user research, recruitment and screening",
  "design optimisation through experiments",
  "rapid prototyping",
  "information architecture",
];

function norm(line: string) {
  return line.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ").trim();
}

/** Summary headings beyond "Summary" and "Professional summary" are recognised outside the legacy layout. */
let extraSummaryHeadings = false;
/** True only while rebuilding earlier output, which added its own bold, to recognise saved baselines. */
let earlierBold = false;

function summaryKey(key: string) {
  return key === "summary" || key === "professional summary" || (extraSummaryHeadings && isSummaryHeading(key));
}

function isSection(line: string) {
  return SECTION.has(norm(line)) || summaryKey(norm(line));
}

function isDateLine(line: string) {
  return DATE_LINE.test(line.replace(/\s+/g, " ").trim());
}

function boldMetrics(text: string): string {
  if (!earlierBold) return text;
  return text.replace(
    /(\d+(?:\.\d+)?%|\d+\+|\$\d[\d,.]*\+?|\b\d+\s+to\s+\d+\b|\b\d+\s+(?:designers?|direct reports|government agencies|UXers)\b)/gi,
    (match) => `**${match}**`,
  );
}

function compact(lines: string[]): string[] {
  return lines.map((line) => line.trim()).filter(Boolean);
}

function mergeStructure(lines: string[]): string[] {
  const compactLines = compact(lines);
  const dated: string[] = [];
  for (let i = 0; i < compactLines.length; i++) {
    let line = compactLines[i];
    while (
      i + 1 < compactLines.length &&
      line.startsWith("(") &&
      !line.includes(")")
    ) {
      i++;
      line = `${line} ${compactLines[i]}`.replace(/\s+/g, " ");
    }
    dated.push(line);
  }

  const titled: string[] = [];
  for (let i = 0; i < dated.length; i++) {
    const line = dated[i];
    const next = dated[i + 1] || "";
    if (line.endsWith("/") && next && !isDateLine(next) && next.length < 40) {
      titled.push(`${line.replace(/\/$/, "").trim()} / ${next}`);
      i++;
      continue;
    }
    if (/user experience$/i.test(line) && /^consultant$/i.test(next)) {
      titled.push(`${line} ${next}`);
      i++;
      continue;
    }
    if (/^national university$/i.test(line) && /^of singapore$/i.test(next)) {
      titled.push("National University of Singapore");
      i++;
      continue;
    }
    if (/^user experience$/i.test(line) && /^and design$/i.test(next)) {
      titled.push("User experience and design");
      i++;
      continue;
    }
    if (/^leadership,$/i.test(line) && /^operations and$/i.test(next) && /^management$/i.test(dated[i + 2] || "")) {
      titled.push("Leadership, operations and management");
      i += 2;
      continue;
    }
    titled.push(line);
  }
  return titled;
}

function extractContacts(text: string) {
  const email = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || "";
  const phone =
    text.match(/\+\d[\d\s().-]{7,}\d/)?.[0]?.replace(/\s+/g, " ").trim() || "";
  const urls = [...text.matchAll(/https?:\/\/[^\s)]+/gi)].map((m) =>
    normalizeUrl(m[0]),
  );
  const linkedin =
    urls.find((url) => /linkedin\.com/i.test(url)) || "";
  const portfolio =
    urls.find((url) => /tumblr|portfolio|behance|dribbble/i.test(url)) || "";
  const medium = urls.find((url) => /medium\.com/i.test(url)) || "";
  const site =
    urls.find((url) => /thequietachievr\.com\/?$/i.test(url)) ||
    urls.find((url) => /thequietachievr\.com$/i.test(url.replace(/\/$/, ""))) ||
    "";
  return {
    email,
    phone,
    linkedin,
    portfolio,
    medium,
    site,
    password: /password/i.test(text),
  };
}

function looksLikeHeaderPart(line: string) {
  if (!line || isSection(line) || isDateLine(line)) return false;
  if (line.length > 64) return false;
  if (/[.!?]$/.test(line)) return false;
  if (/^[-•]/.test(line)) return false;
  if (line.includes(":") && line.length > 28) return false;
  return true;
}

function isProjectStart(line: string) {
  return /^[^:]{2,70}:\s+\S/.test(line) && !/^https?:/i.test(line);
}

function reflow(lines: string[]): string[] {
  const out: string[] = [];
  for (const line of lines) {
    const prev = out[out.length - 1];
    const nextLower = /^[a-z(\d]/.test(line);
    const connectorWrap =
      prev && /\b(the|and|for|of|to|a|an|their|with)$/i.test(prev);
    const shortWrap =
      prev &&
      prev.length < 55 &&
      /^[A-Z]/.test(line) &&
      !isProjectStart(prev) &&
      !isProjectStart(line);
    const projectWrap =
      prev && isProjectStart(line) && !prev.includes(":") && prev.length < 70;
    const commaWrap = Boolean(prev && prev.endsWith(","));
    const canJoin =
      prev &&
      !/[.!?:]$/.test(prev) &&
      !/^[-•]/.test(line) &&
      !isSection(line) &&
      !isDateLine(line) &&
      (nextLower || shortWrap || projectWrap || connectorWrap || commaWrap);
    if (canJoin) {
      out[out.length - 1] = `${prev} ${line}`.replace(/\s+/g, " ");
    } else {
      out.push(line);
    }
  }
  return out;
}

function parseRoles(lines: string[]): Role[] {
  const roles: Role[] = [];
  let mode: "scan" | "experience-cont" | "other" = "scan";
  let continuationTarget: Role | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const key = norm(line);
    if (key === "experience" || key.startsWith("experience (cont")) {
      mode = key.startsWith("experience (cont") ? "experience-cont" : "scan";
      continuationTarget =
        mode === "experience-cont"
          ? [...roles].reverse().find((role) => role.body.length === 0) || null
          : null;
      continue;
    }
    if (
      summaryKey(key) ||
      key === "expertise" ||
      key.startsWith("expertise (cont") ||
      key === "education" ||
      key === "software and os" ||
      key === "languages" ||
      key === "author" ||
      key === "public speaking" ||
      key === "national university of singapore"
    ) {
      mode = "other";
      continue;
    }

    if (mode === "experience-cont") {
      if (continuationTarget) continuationTarget.body.push(line);
      continue;
    }

    if (mode === "other") continue;
    if (!isDateLine(line)) continue;

    const title = looksLikeHeaderPart(lines[i - 1] || "") ? lines[i - 1] : "";
    const org = looksLikeHeaderPart(lines[i - 2] || "") ? lines[i - 2] : title;
    if (!title) continue;

    const body: string[] = [];
    let k = i + 1;
    while (k < lines.length) {
      const next = lines[k];
      if (isSection(next) || norm(next) === "national university of singapore") break;
      if (isDateLine(next)) break;
      const dateAhead =
        isDateLine(lines[k + 1] || "") ||
        (looksLikeHeaderPart(lines[k + 1] || "") && isDateLine(lines[k + 2] || ""));
      if (dateAhead && looksLikeHeaderPart(next)) break;
      body.push(next);
      k++;
    }

    const swapped =
      extraSummaryHeadings &&
      Boolean(org && title !== org) &&
      titleLeaning(org, title) > 0;
    roles.push({
      org: swapped ? title : org || title,
      title: swapped ? org : org && title !== org ? title : "",
      dates: line.replace(/^\(|\)$/g, "").trim(),
      body: reflow(body),
    });
  }

  for (const role of roles) role.body = reflow(role.body);

  roles.sort((a, b) => dateSortKey(b.dates) - dateSortKey(a.dates));
  return roles;
}

function collectBlock(lines: string[], startKeys: string[], stop: (line: string) => boolean) {
  const out: string[] = [];
  let on = false;
  for (const line of lines) {
    const key = norm(line);
    if (startKeys.includes(key)) {
      on = true;
      continue;
    }
    if (on && stop(line)) break;
    if (on) out.push(line);
  }
  return reflow(out);
}

function skillBlocks(lines: string[]) {
  const blocks: { heading: string; body: string[] }[] = [];
  let current: { heading: string; body: string[] } | null = null;
  const seen = new Set<string>();

  const flush = () => {
    if (!current) return;
    const body: string[] = [];
    for (const line of reflow(current.body)) {
      if (seen.has(line)) continue;
      seen.add(line);
      body.push(line);
    }
    blocks.push({ heading: current.heading, body });
    current = null;
  };

  for (const line of lines) {
    const key = norm(line);
    if (key === "expertise" || key.startsWith("expertise (cont")) continue;
    if (SKILL_HEADINGS.includes(key)) {
      flush();
      current = { heading: line, body: [] };
      continue;
    }
    if (
      key === "education" ||
      key === "languages" ||
      key === "software and os" ||
      key === "national university of singapore" ||
      /^bachelor of /i.test(line)
    ) {
      flush();
      continue;
    }
    if (current) current.body.push(line);
  }
  flush();
  return blocks;
}

function projectBullets(body: string[]): string[] {
  return body.map((line) => {
    const cleaned = line.replace(/^[-•]\s*/, "").trim();
    const project = cleaned.match(/^([^:]{2,70}):\s+(.+)$/);
    if (earlierBold && project && !/https?:/i.test(project[1])) {
      return `- **${project[1].trim()}:** ${boldMetrics(project[2].trim())}`;
    }
    return `- ${boldMetrics(cleaned)}`;
  });
}

function hasMetric(lines: string[]) {
  return /(\d+(?:\.\d+)?%|\d+\+|\$\d|\b\d+\s+(?:designers?|direct reports|government agencies|UXers)\b|\b\d+\s+to\s+\d+\b)/i.test(
    lines.join(" "),
  );
}

function roleHasMetric(role: Role) {
  return hasMetric(role.body);
}

const MARKDOWN_SECTION_SOURCE: Record<string, string> = {
  skills: "Expertise",
  writing: "Author",
  speaking: "Public speaking",
  tools: "Software and OS",
};

/** Turns baseline Markdown, such as a saved After CV edit, back into the plain CV text the parser reads. */
export function markdownCvToSource(markdown: string): string {
  const lines = markdown.replace(/\r/g, "").split("\n");
  if (!/^#\s+\S/.test(lines.find((line) => line.trim())?.trim() || "")) return markdown;
  if (!lines.some((line) => /^##\s+\S/.test(line))) return markdown;
  const out: string[] = [];
  let inExperience = false;
  for (const raw of lines) {
    const line = raw.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\s+$/, "");
    const h1 = line.match(/^#\s+(.+)$/);
    const h2 = line.match(/^##\s+(.+)$/);
    const h3 = line.match(/^###\s+(.+)$/);
    if (h1) out.push(h1[1].trim());
    else if (h2) {
      inExperience = norm(h2[1]) === "experience";
      out.push(MARKDOWN_SECTION_SOURCE[norm(h2[1])] || h2[1].trim());
    } else if (!inExperience && /^[-•]\s+/.test(line)) {
      out.push(line.replace(/^[-•]\s+/, ""));
    } else if (h3) {
      const [title, org] = h3[1].split(/\s+—\s+/);
      if (org) out.push(org.trim(), title.trim());
      else out.push(title.trim());
    } else {
      out.push(line.replace(/^(?:Phone|Email|LinkedIn|Portfolio|Writing|Site):\s+/, ""));
    }
  }
  return out.join("\n");
}

/**
 * `legacy` rebuilds the earlier layout, and `addBold` the earlier automatic bolding,
 * so baselines saved with them can be recognised and updated.
 */
export function buildBaseline(raw: string, legacy = false, addBold = legacy): BaselineResult {
  const formatted = buildFormattedBaseline(raw, legacy, addBold);
  if (formatted) return formatted;
  extraSummaryHeadings = !legacy;
  earlierBold = addBold;
  try {
    if (addBold || !raw.includes("**")) return buildPlainBaseline(raw, legacy);
    // Parse without markers so bold headings and dates are still recognised, then restore the bold.
    const source = boldSource(raw);
    const result = buildPlainBaseline(raw.replace(/\*\*([^*\n]+)\*\*/g, "$1"), legacy);
    return hasBold(source) ? { ...result, markdown: carryBoldToMarkdown(result.markdown, source) } : result;
  } finally {
    extraSummaryHeadings = false;
    earlierBold = false;
  }
}

function buildPlainBaseline(raw: string, legacy: boolean): BaselineResult {
  const source = markdownCvToSource(raw).trim();
  if (!source) {
    return {
      markdown: "",
      changes: [],
      questions: [
        {
          id: "q-empty",
          question: "Paste or load a CV before running the baseline.",
          source: "tim",
          section: SECTION_WHOLE_CV,
        },
      ],
      rejected: [],
    };
  }

  const cleaned = cleanExtractedText(source);
  const lines = mergeStructure(cleaned.split("\n"));
  const changes: ChangeItem[] = [];
  const questions: QuestionItem[] = [];
  const rejected: string[] = [];

  const name =
    lines.find(
      (line) =>
        line &&
        !line.includes("@") &&
        !/^m\s+\+/i.test(line) &&
        line.length < 60 &&
        !isDateLine(line) &&
        !isSection(line),
    ) || "Candidate";

  const contacts = extractContacts(cleaned);
  const roles = parseRoles(lines);

  const software = collectBlock(lines, ["software and os"], (line) =>
    ["languages", "education"].includes(norm(line)) ||
    SKILL_HEADINGS.includes(norm(line)),
  ).join(" ");

  const languages = collectBlock(lines, ["languages"], (line) =>
    ["software and os", "education"].includes(norm(line)) ||
    SKILL_HEADINGS.includes(norm(line)),
  ).join(" ");

  const educationBits = lines.filter(
    (line) =>
      /national university of singapore/i.test(line) ||
      /bachelor of computing/i.test(line) ||
      /human-computer interaction/i.test(line) ||
      /traditional chinese medicine/i.test(line) ||
      /macnus/i.test(line) ||
      (isDateLine(line) && /2000/.test(line) && /2004/.test(line)),
  );

  const writing = collectBlock(lines, ["author"], (line) =>
    norm(line).startsWith("experience (cont") || norm(line) === "public speaking",
  );
  const speaking = collectBlock(lines, ["public speaking"], (line) => {
    const key = norm(line);
    return (
      key === "education" ||
      key === "expertise" ||
      key === "national university of singapore" ||
      SKILL_HEADINGS.includes(key)
    );
  });

  const skills = skillBlocks(lines);
  const summaryLine = lines.find((line) => summaryKey(norm(line))) || "";
  const summaryHeading = legacy || !summaryLine || headingKey(summaryLine) === "summary" ? SECTION_SUMMARY : summaryLine;
  const summary = collectBlock(lines, ["summary", "professional summary", ...(legacy ? [] : [norm(summaryLine)].filter(Boolean))], (line) => isSection(line));

  const out: string[] = [];
  out.push(`# ${name}`);
  const contactBits = [
    contacts.phone ? `Phone: ${contacts.phone}` : "",
    contacts.email ? `Email: ${contacts.email}` : "",
    contacts.linkedin ? `LinkedIn: ${contacts.linkedin}` : "",
    contacts.portfolio
      ? `Portfolio: ${contacts.portfolio}${contacts.password ? " (password protected in the source CV)" : ""}`
      : "",
    contacts.medium ? `Writing: ${contacts.medium}` : "",
    contacts.site ? `Site: ${contacts.site}` : "",
  ].filter(Boolean);
  if (contactBits.length) out.push("", contactBits.join("  \n"));
  if (summary.length) out.push("", `## ${summaryHeading}`, "", ...summary.map((line) => boldMetrics(line)));

  if (roles.length) {
    out.push("", "## Experience");
    for (const role of roles) {
      // Change and question sections are matched to these headings by roleLabel.
      if (legacy) {
        const heading = role.title ? `### ${role.title} — ${role.org}` : `### ${role.org}`;
        out.push("", heading, role.dates);
      } else {
        out.push("", ...conventionalRoleHeadings(3, role.title, role.org, role.dates));
      }
      const bullets = projectBullets(role.body);
      if (bullets.length) out.push(...(!legacy && role.title ? ["", ...bullets] : bullets));
    }
  } else {
    out.push("", "## Experience", "", cleaned);
    questions.push({
      id: "q-roles",
      question:
        "I could not reliably split this CV into roles. Confirm the employer, title, and dates for each role.",
      source: "tim",
      section: SECTION_EXPERIENCE,
    });
  }

  if (writing.length) {
    out.push("", "## Writing", "", ...writing.map((line) => `- ${boldMetrics(line)}`));
  }
  if (speaking.length) {
    out.push("", "## Speaking", "", ...speaking.map((line) => `- ${boldMetrics(line)}`));
  }

  if (skills.length) {
    out.push("", "## Skills");
    for (const block of skills) {
      out.push("", `### ${block.heading}`);
      if (block.body.length) {
        out.push(...block.body.map((line) => `- ${boldMetrics(line)}`));
      } else {
        out.push(`- ${block.heading}`);
      }
    }
  }

  if (software) out.push("", "## Tools", "", software);
  if (languages) out.push("", "## Languages", "", languages);
  if (educationBits.length) {
    out.push(
      "",
      "## Education",
      "",
      ...[...new Set(educationBits)].map((item) => `- ${boldMetrics(item)}`),
    );
  }

  const markdown = `${out.join("\n").replace(/\n{3,}/g, "\n\n").trim()}\n`;

  const sections = cvSections(markdown);

  if (contactBits.length) {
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
      label: "Reordered experience newest first",
      detail: `Placed ${roles.length} roles in reverse chronological order and kept each employer, title, and date from the source.`,
      source: "tim",
      section: SECTION_EXPERIENCE,
      bucket: "done",
    });
  }

  const readRoles = legacy ? [] : cvOutline(markdown).sections.flatMap((section) => section.roles);
  const labelOf = (role: Role) =>
    (readRoles.length === roles.length && readRoles[roles.indexOf(role)]?.label) || roleLabel(role.title, role.org);

  roles.forEach((role, index) => {
    const section = labelOf(role);
    if (role.body.some((line) => isProjectStart(line))) {
      changes.push({
        id: `c-group-${index}`,
        label: "Grouped named client work into project bullets",
        detail:
          "Turned source lines such as client and deliverable into project bullets. Check each project kept its own deliverable. No new clients were added.",
        source: "tim",
        section,
        bucket: "check",
      });
    }
    if (earlierBold && roleHasMetric(role)) {
      changes.push({
        id: `c-bold-${index}`,
        label: "Bolded metrics already in the source",
        detail: "Bold marks numbers that already appear in this role. No new metrics were added.",
        source: "tim",
        section,
        bucket: "done",
      });
    }
  });

  for (const section of sections) {
    if (section.label === SECTION_CONTACT || section.label === SECTION_EXPERIENCE) continue;
    if (roles.some((role) => labelOf(role) === section.label)) continue;
    if (!earlierBold || !hasMetric(section.lines)) continue;
    changes.push({
      id: `c-bold-${section.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      label: "Bolded metrics already in the source",
      detail: "Bold marks numbers that already appear in this section. No new metrics were added.",
      source: "tim",
      section: section.label,
      bucket: "done",
    });
  }

  if (educationBits.length) {
    changes.push({
      id: "c-edu",
      label: "Moved education to the bottom",
      detail: "Kept the education facts from the source and placed them after experience and skills.",
      source: "tim",
      section: SECTION_EDUCATION,
      bucket: "done",
    });
  }

  const rawLines = cleaned.split("\n").map((line) => line.trim());
  const duplicate = rawLines.filter(
    (line, index, all) => line.length > 40 && all.indexOf(line) !== index,
  );
  if (duplicate.length) {
    const home = sections.find((section) =>
      section.lines.some((line) => duplicate.some((repeat) => line.includes(repeat))),
    );
    changes.push({
      id: "c-dup",
      label: "Kept repeated source sentences once",
      detail: `The source repeats ${duplicate.length === 1 ? "a sentence" : `${duplicate.length} sentences`}. The baseline keeps each fact once. Check nothing you meant to repeat was lost.`,
      source: "tim",
      section: home?.label || SECTION_WHOLE_CV,
      bucket: "check",
    });
  }

  changes.push({
    id: "c-clean",
    label: "Cleaned PDF extraction noise",
    detail:
      "Removed page markers and rejoined words split across line breaks. No facts were added.",
    source: "tim",
    section: SECTION_WHOLE_CV,
    bucket: "done",
  });
  if (roles.length) {
    changes.push({
      id: "c-single",
      label: "Moved the CV to a single-column baseline",
      detail: "Used simple headings and bullets so the baseline stays machine readable.",
      source: "tim",
      section: SECTION_WHOLE_CV,
      bucket: "done",
    });
  }

  if (!summary.length) {
    questions.push({
      id: "q-summary",
      question:
        "The source CV has no professional summary. Should the baseline stay without one, or do you want to supply a summary in your own words?",
      source: "tim",
      section: SECTION_SUMMARY,
    });
  }

  roles.forEach((role, index) => {
    if (roleHasMetric(role)) return;
    const label = labelOf(role);
    questions.push({
      id: `q-metric-${index}`,
      question: `${label}: what impact, scale, or outcome can you confirm for this role? The source does not state a number, so the baseline does not add one.`,
      source: "tim",
      section: label,
    });
  });

  if (contacts.password) {
    questions.push({
      id: "q-portfolio",
      question:
        "The source marks a portfolio URL as password protected. Which public case-study URL should the baseline use?",
      source: "tim",
      section: SECTION_CONTACT,
    });
  }

  if (!contacts.phone || !contacts.email) {
    questions.push({
      id: "q-contact",
      question: "Confirm the phone number and email that should appear on the baseline.",
      source: "tim",
      section: SECTION_CONTACT,
    });
  }

  if (roles.length < 8) {
    questions.push({
      id: "q-role-count",
      question:
        "Some roles may not have been split cleanly from the source text. Confirm every employer, title, and date before treating this baseline as final.",
      source: "tim",
      section: SECTION_EXPERIENCE,
    });
  }

  rejected.push(
    "Did not add a professional summary, AI skills, or job-description keywords that are absent from the source CV.",
  );

  return { markdown, changes, questions, rejected };
}
