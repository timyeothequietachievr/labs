import {
  cvSections,
  SECTION_CONTACT,
  SECTION_EDUCATION,
  SECTION_EXPERIENCE,
  SECTION_SUMMARY,
  SECTION_WHOLE_CV,
} from "./change-groups";
import { phrases, tailorBaseline } from "./tailor";
import { dateSortKey, escapeRegExp } from "./text";
import type {
  ChangeItem,
  ConfirmedReview,
  CvReview,
  QuestionItem,
  TailorResult,
} from "./types";

const DATE_LINE =
  /^\(?\s*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{4}|\d{4})\s*[-–—]\s*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{4}|\d{4}|present|current)\s*\)?$/i;
const METRIC =
  /(\d+(?:\.\d+)?%|\d+\+|\$\d[\d,.]*\+?|\b\d+\s+to\s+\d+\b|\b\d+\s+(?:designers?|direct reports|government agencies|UXers)\b)/gi;
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE = /\+\d[\d\s().-]{7,}\d|(?:^|\n)Phone:\s*(0\d(?:[\s.-]?\d){8,9})\s*(?=\n|$)/;

function slug(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

function plain(value: string) {
  return value.replace(/\*\*/g, "");
}

function unique(values: string[]) {
  return Array.from(new Set(values));
}

/** Text outside **bold** spans. */
function unbolded(line: string) {
  return line.replace(/\*\*[^*]+\*\*/g, " ");
}

function quote(values: string[]) {
  return unique(values)
    .slice(0, 4)
    .map((value) => `"${value}"`)
    .join(", ");
}

function check(id: string, section: string, label: string, detail: string): ChangeItem {
  return { id, label, detail, source: "tim", section, bucket: "check" };
}

type Role = { label: string; heading: string; dates: string; body: string[] };

function savedRoles(markdown: string): Role[] {
  const roles: Role[] = [];
  let inExperience = false;
  let current: Role | null = null;
  for (const raw of markdown.replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    if (/^##\s+/.test(line)) {
      inExperience = line.replace(/^##\s+/, "").toLowerCase() === "experience";
      current = null;
      continue;
    }
    if (/^#\s+/.test(line)) {
      inExperience = false;
      current = null;
      continue;
    }
    if (inExperience && /^###\s+/.test(line)) {
      const heading = plain(line.replace(/^###\s+/, ""));
      const [title, org] = heading.split(/\s+—\s+/);
      current = {
        label: org ? `${title.trim()}, ${org.trim()}` : title.trim(),
        heading,
        dates: "",
        body: [],
      };
      roles.push(current);
      continue;
    }
    if (current && line) {
      if (!current.dates && !current.body.length && DATE_LINE.test(plain(line))) {
        current.dates = plain(line);
      } else {
        current.body.push(line);
      }
    }
  }
  return roles;
}

function sectionContent(markdown: string, section?: string) {
  if (!section || section === SECTION_WHOLE_CV) return markdown;
  return cvSections(markdown)
    .filter((entry) => entry.label === section)
    .map((entry) => entry.lines.join("\n"))
    .join("\n");
}

export function reviewFingerprint(
  markdown: string,
  item: ChangeItem | QuestionItem,
): string {
  const detail = "question" in item ? item.question : `${item.label}\n${item.detail}`;
  return `${detail}\n---\n${sectionContent(markdown, item.section)}`;
}

function applyConfirmations(
  markdown: string,
  changes: ChangeItem[],
  questions: QuestionItem[],
  confirmed: ConfirmedReview[],
): CvReview {
  const kept: ConfirmedReview[] = [];
  const isConfirmed = (item: ChangeItem | QuestionItem) => {
    const match = confirmed.find(
      (entry) =>
        entry.id === item.id && entry.fingerprint === reviewFingerprint(markdown, item),
    );
    if (match) kept.push(match);
    return Boolean(match);
  };
  return {
    changes: changes.filter((item) => !isConfirmed(item)),
    questions: questions.filter((item) => !isConfirmed(item)),
    confirmed: kept,
  };
}

/** Checks a saved CV as written. The saved wording is never rewritten here. */
export function reviewBaseline(markdown: string, confirmed: ConfirmedReview[] = []): CvReview {
  const text = markdown.replace(/\r/g, "");
  const lines = text.split("\n").map((line) => line.trim());
  const changes: ChangeItem[] = [];
  const questions: QuestionItem[] = [];
  const sections = cvSections(text);
  const roles = savedRoles(text);
  const first = lines.find(Boolean) || "";
  const headings = lines.filter((line) => /^##\s+/.test(line)).map((line) => line.replace(/^##\s+/, ""));

  const structure: string[] = [];
  if (!/^#\s+\S/.test(first)) structure.push("Start the CV with the person's name as a # heading.");
  if (!headings.some((heading) => heading.toLowerCase() === "experience")) {
    structure.push('Add an "## Experience" heading.');
  }
  if (lines.some((line) => /^\|.*\|$/.test(line))) {
    structure.push("Turn the table into simple headings and bullets.");
  }

  const headerEnd = lines.findIndex((line) => /^##\s+/.test(line));
  const header = (headerEnd === -1 ? lines : lines.slice(0, headerEnd)).join("\n");
  const contactPlain = plain(header);
  const email = contactPlain.match(EMAIL)?.[0] || "";
  const phoneMatch = contactPlain.match(PHONE);
  const phone = (phoneMatch?.[1] || phoneMatch?.[0] || "").trim();
  const contactIssues: string[] = [];
  if (email && !contactPlain.split("\n").some((line) => line.trim() === `Email: ${email}`)) {
    contactIssues.push(`write the email as "Email: ${email}"`);
  }
  if (phone && !contactPlain.split("\n").some((line) => line.trim() === `Phone: ${phone}`)) {
    contactIssues.push(`write the phone number as "Phone: ${phone}"`);
  }
  const bareUrls = contactPlain.match(/(?:^|[\s(])((?:www\.)?(?:linkedin\.com|behance\.net|dribbble\.com|tumblr\.com)\/[^\s)]+|www\.[^\s)]+)/gi) || [];
  if (bareUrls.length) {
    contactIssues.push(`write ${quote(bareUrls.map((url) => url.trim()))} as a full URL starting with https://`);
  }
  if (contactIssues.length) {
    changes.push(
      check(
        "c-contact",
        SECTION_CONTACT,
        "Write contact details and URLs in full",
        `To make the CV work on paper, ${contactIssues.join("; ")}.`,
      ),
    );
  }

  const dated = roles.filter((role) => role.dates);
  let outOfOrder = false;
  for (let i = 1; i < dated.length; i++) {
    if (dateSortKey(dated[i].dates) > dateSortKey(dated[i - 1].dates)) outOfOrder = true;
  }
  if (outOfOrder) {
    changes.push(
      check(
        "c-order",
        SECTION_EXPERIENCE,
        "Reorder experience newest first",
        "The roles are not in reverse chronological order. Place the newest role first.",
      ),
    );
  }

  for (const role of roles) {
    if (!role.dates) {
      changes.push(
        check(
          `c-dates-${slug(role.label)}`,
          role.label,
          "Add the dates for this role",
          `Put the dates for ${role.label} on the line directly under its heading, for example Mar 2021 - Present. Use only dates you can confirm.`,
        ),
      );
    }
    const ungrouped = role.body.filter((line) => {
      if (/^#{4,6}\s+/.test(line)) return false;
      const content = plain(line).replace(/^[-•]\s*/, "");
      const project = content.match(/^([^:]{2,70}):\s+\S/);
      if (!project || /https?/i.test(project[1])) return false;
      return !/^[-•]\s+\*\*[^*]+:\*\*\s+\S/.test(line) && !/^[-•]\s+\*\*[^*]+\*\*:\s+\S/.test(line);
    });
    if (ungrouped.length) {
      changes.push(
        check(
          `c-group-${slug(role.label)}`,
          role.label,
          "Group named client work into project bullets",
          `Write ${quote(ungrouped.map((line) => plain(line).replace(/^[-•]\s*/, "").split(":")[0]))} as a bullet with the project name in bold, followed by its deliverable.`,
        ),
      );
    }
    const notBullets = role.body.filter(
      (line) => !/^[-•]\s+/.test(line) && !/^#{4,6}\s+/.test(line) && !/^\d+[.)]\s+/.test(line),
    );
    if (notBullets.length) {
      structure.push(`Turn the plain lines under ${role.label} into bullets.`);
    }
  }

  for (const section of sections) {
    if (section.label === SECTION_CONTACT) continue;
    const missing: string[] = [];
    for (const line of section.lines) {
      if (DATE_LINE.test(plain(line).trim())) continue;
      const matches = unbolded(line).match(METRIC) || [];
      missing.push(...matches);
    }
    if (missing.length) {
      changes.push(
        check(
          `c-bold-${slug(section.label)}`,
          section.label,
          "Bold metrics already in this section",
          `Bold ${quote(missing)} with ** on both sides. No new metrics are needed.`,
        ),
      );
    }
  }

  const education = headings.findIndex((heading) => heading.toLowerCase() === "education");
  if (education !== -1 && education !== headings.length - 1) {
    changes.push(
      check(
        "c-edu",
        SECTION_EDUCATION,
        "Move education to the bottom",
        "Education is followed by another section. Place it after experience and skills.",
      ),
    );
  }

  const seen = new Map<string, number>();
  const duplicates: { line: string; section: string }[] = [];
  for (const section of sections) {
    for (const raw of section.lines) {
      const line = plain(raw).trim().replace(/^[-•]\s*/, "").replace(/\s+/g, " ");
      if (line.length <= 40) continue;
      const key = line.toLowerCase();
      if (seen.has(key)) {
        if (!duplicates.some((item) => item.line.toLowerCase() === key)) {
          duplicates.push({ line, section: section.label });
        }
      } else {
        seen.set(key, 1);
      }
    }
  }
  duplicates.forEach((duplicate, index) => {
    changes.push(
      check(
        index === 0 ? "c-dup" : `c-dup-${index}`,
        duplicate.section,
        "Remove repeated sentence",
        `${quote([duplicate.line])} appears more than once. Keep each fact once unless you meant to repeat it.`,
      ),
    );
  });

  const noise = lines.filter(
    (line) => /^page\s+\d*\s*of\s*\d*$/i.test(line) || /\w-\s*$/.test(line),
  );
  if (noise.length) {
    changes.push(
      check(
        "c-clean",
        SECTION_WHOLE_CV,
        "Clean PDF extraction noise",
        `Remove page markers or rejoin words split across line breaks: ${quote(noise)}.`,
      ),
    );
  }
  if (structure.length) {
    changes.push(
      check(
        "c-single",
        SECTION_WHOLE_CV,
        "Use a single-column baseline",
        unique(structure).join(" "),
      ),
    );
  }

  const summary = sections
    .filter((section) => ["summary", "professional summary"].includes(section.label.toLowerCase()))
    .some((section) => section.lines.some((line) => line.trim()));
  if (!summary) {
    questions.push({
      id: "q-summary",
      question:
        "The source CV has no professional summary. Should the baseline stay without one, or do you want to supply a summary in your own words?",
      source: "tim",
      section: SECTION_SUMMARY,
    });
  }

  if (!roles.length) {
    questions.push({
      id: "q-roles",
      question:
        "I could not reliably split this CV into roles. Confirm the employer, title, and dates for each role.",
      source: "tim",
      section: SECTION_EXPERIENCE,
    });
  }
  for (const role of roles) {
    METRIC.lastIndex = 0;
    const hasMetric = new RegExp(METRIC.source, "i").test(plain(role.body.join(" ")));
    if (!hasMetric) {
      questions.push({
        id: `q-metric-${slug(role.label)}`,
        question: `${role.label}: what impact, scale, or outcome can you confirm for this role? The source does not state a number, so the baseline does not add one.`,
        source: "tim",
        section: role.label,
      });
    }
  }

  if (/password/i.test(header)) {
    questions.push({
      id: "q-portfolio",
      question:
        "The source marks a portfolio URL as password protected. Which public case-study URL should the baseline use?",
      source: "tim",
      section: SECTION_CONTACT,
    });
  }
  if (!phone || !email) {
    questions.push({
      id: "q-contact",
      question: "Confirm the phone number and email that should appear on the baseline.",
      source: "tim",
      section: SECTION_CONTACT,
    });
  }
  const clearlySplit =
    roles.length > 0 &&
    roles.every((role) => Boolean(role.dates && /\s+—\s+/.test(role.heading)));
  if (roles.length < 8 && !clearlySplit) {
    questions.push({
      id: "q-role-count",
      question:
        "Some roles may not have been split cleanly from the source text. Confirm every employer, title, and date before treating this baseline as final.",
      source: "tim",
      section: SECTION_EXPERIENCE,
    });
  }

  return applyConfirmations(text, changes, questions, confirmed);
}

function keywordOccurrences(markdown: string, term: string) {
  let present = false;
  const unboldSections: string[] = [];
  const pattern = new RegExp(`\\b${escapeRegExp(term)}\\b`, "i");
  for (const section of cvSections(markdown)) {
    for (const line of section.lines) {
      if (pattern.test(plain(line))) present = true;
      if (pattern.test(unbolded(line)) && !unboldSections.includes(section.label)) {
        unboldSections.push(section.label);
      }
    }
  }
  // Headings are not part of section.lines.
  for (const line of markdown.split("\n")) {
    if (/^#/.test(line) && pattern.test(plain(line))) present = true;
  }
  return { present, unboldSections };
}

export function reviewTailored(input: {
  markdown: string;
  baseline: string;
  jd: string;
  sourceCv: string;
  keywords: string[];
  confirmed?: ConfirmedReview[];
}): CvReview & { meta: TailorResult } {
  const { markdown, baseline, jd, sourceCv, keywords } = input;
  const base = reviewBaseline(markdown);
  // Fact-check against the baseline and original CV, never against the edited tailored text itself.
  const tailored = tailorBaseline(markdown, jd, `${sourceCv}\n${baseline}`);
  const changes = [...base.changes];
  const questions = [...base.questions];

  if (!jd.trim()) {
    questions.push(...tailored.questions);
  } else {
    const lowerJd = jd.toLowerCase();
    const baselineLower = plain(baseline).toLowerCase();
    const terms = unique(
      [...phrases(jd), ...keywords.map((keyword) => keyword.trim()).filter(Boolean)].map(
        (term) => term.toLowerCase(),
      ),
    );

    const bySection = new Map<string, string[]>();
    for (const term of terms) {
      const found = keywordOccurrences(markdown, term);
      for (const section of found.unboldSections) {
        const list = bySection.get(section) || [];
        list.push(term);
        bySection.set(section, list);
      }
    }
    bySection.forEach((list, section) => {
      changes.push({
        id: `j-bold-${slug(section)}`,
        label: "Bold job-description words already in this section",
        detail: `Bold ${quote(list)} with ** on both sides. Keep the existing wording.`,
        source: "jobbie",
        section,
        bucket: "check",
      });
    });

    questions.push(...tailored.questions);

    // A selected keyword that the baseline supports but the tailored edit removed.
    for (const keyword of keywords) {
      const term = keyword.trim();
      if (!term || !lowerJd.includes(term.toLowerCase())) continue;
      const supported = new RegExp(`\\b${escapeRegExp(term)}\\b`, "i").test(baselineLower);
      const present = keywordOccurrences(markdown, term).present;
      if (supported && !present) {
        changes.push({
          id: `j-removed-${slug(term)}`,
          label: `Restore "${term}" from the baseline`,
          detail: `The job description asks for "${term}", and CV: Baseline edits includes it. This tailored CV no longer mentions it.`,
          source: "jobbie",
          section: SECTION_WHOLE_CV,
          bucket: "check",
        });
      }
    }

    const baseRoles = savedRoles(baseline);
    const tailoredRoles = savedRoles(markdown);
    const altered = baseRoles.filter(
      (role) =>
        !tailoredRoles.some(
          (other) => other.heading === role.heading && other.dates === role.dates,
        ),
    );
    if (altered.length) {
      changes.push({
        id: "j-structure",
        label: "Check roles against the baseline",
        detail: `${quote(altered.map((role) => `${role.heading}${role.dates ? `, ${role.dates}` : ""}`))} differs from CV: Baseline edits or is missing. Keep employer, title, and dates consistent with the baseline.`,
        source: "tim",
        section: SECTION_EXPERIENCE,
        bucket: "check",
      });
    }
  }

  const review = applyConfirmations(markdown, changes, questions, input.confirmed || []);
  return {
    ...review,
    meta: {
      ...tailored,
      markdown,
      changes: review.changes,
      questions: review.questions,
    },
  };
}

