import type { ChangeItem, ConfirmedReview, QuestionItem } from "@/lib/cv-tool/types";

export type RolePreviewBullet = { match: string; line: string };

export type RolePreview = {
  id: string;
  notionUrlIncludes: string;
  roles: { employer: string; bullets: RolePreviewBullet[] }[];
  changes: ChangeItem[];
  questions: QuestionItem[];
  /** One-time follow-up for a preview that was already applied. */
  revision?: string;
  /** Question ids the follow-up removes. */
  dropQuestionIds?: string[];
};

function plainBullet(line: string) {
  return line.replace(/\*\*/g, "").replace(/^[-•]\s+/, "").trim();
}

function roleRanges(lines: string[], employer: string) {
  const ranges: { start: number; end: number }[] = [];
  for (let index = 0; index < lines.length; index++) {
    if (!/^###\s+/.test(lines[index]) || !lines[index].includes(employer)) continue;
    let end = lines.length;
    for (let next = index + 1; next < lines.length; next++) {
      if (/^#{1,3}\s+/.test(lines[next])) {
        end = next;
        break;
      }
    }
    ranges.push({ start: index, end });
  }
  return ranges;
}

/** True when this saved CV is the one the one-off preview is for. */
export function previewMatches(notionUrl: string, markdown: string, preview: RolePreview) {
  if (preview.notionUrlIncludes && notionUrl.includes(preview.notionUrlIncludes)) return true;
  return preview.roles.every((role) => markdown.includes(role.employer));
}

/**
 * Replaces only the named bullets in the named roles.
 * A bullet Tim already rewrote, so it no longer contains the old lead-in, stays as he left it.
 * Every other line, including the IDP role, is copied through unchanged.
 */
export function applyRolePreviewMarkdown(markdown: string, preview: RolePreview) {
  const lines = markdown.split("\n");
  for (const role of preview.roles) {
    for (const range of roleRanges(lines, role.employer)) {
      for (let index = range.start + 1; index < range.end; index++) {
        const plain = plainBullet(lines[index]);
        const bullet = role.bullets.find((item) => plain.includes(item.match));
        if (!bullet || plain === plainBullet(bullet.line)) continue;
        lines[index] = bullet.line;
      }
    }
  }
  return lines.join("\n");
}

function leadInOf(line: string) {
  const match = plainBullet(line).match(/^([^:]{2,70}):\s+\S/);
  return match ? match[1].trim() : "";
}

function stripProjectPlaceholders(line: string) {
  return line
    .replace(/\s*Standard:\s*\[INSERT[^\]]*\]\.?/g, "")
    .replace(/\s*Dollar value:\s*\[INSERT[^\]]*\]\.?/g, "")
    .replace(/[ \t]+$/g, "");
}

/**
 * Removes dollar-value and standard placeholders from responsibility bullets
 * named in the preview. A line Tim rewrote past that lead-in stays as he left it.
 * Placeholders he already replaced stay too. Project bullets are copied through.
 */
export function applyProjectOnlyPreview(markdown: string, preview: RolePreview) {
  const lines = markdown.split("\n");
  for (const role of preview.roles) {
    const responsibility = new Set(
      role.bullets
        .filter((bullet) => !/dollar value|standard:/i.test(bullet.line))
        .map((bullet) => leadInOf(bullet.line))
        .filter(Boolean),
    );
    if (!responsibility.size) continue;
    for (const range of roleRanges(lines, role.employer)) {
      for (let index = range.start + 1; index < range.end; index++) {
        const lead = leadInOf(lines[index]);
        if (!responsibility.has(lead)) continue;
        lines[index] = stripProjectPlaceholders(lines[index]);
      }
    }
  }
  return lines.join("\n");
}

export function dropPreviewQuestions(questions: QuestionItem[], preview: RolePreview) {
  const drop = new Set(preview.dropQuestionIds || []);
  if (!drop.size) return questions;
  return questions.filter((item) => !drop.has(item.id));
}

export function mergePreviewReview(
  changes: ChangeItem[],
  questions: QuestionItem[],
  preview: RolePreview,
  confirmed: ConfirmedReview[],
) {
  const confirmedIds = new Set(confirmed.map((entry) => entry.id));
  const changeIds = new Set(changes.map((item) => item.id));
  const questionIds = new Set(questions.map((item) => item.id));
  return {
    changes: [
      ...changes,
      ...preview.changes.filter((item) => !changeIds.has(item.id) && !confirmedIds.has(item.id)),
    ],
    questions: [
      ...questions,
      ...preview.questions.filter((item) => !questionIds.has(item.id) && !confirmedIds.has(item.id)),
    ],
  };
}

export function isRolePreview(value: unknown): value is RolePreview {
  if (!value || typeof value !== "object") return false;
  const preview = value as Partial<RolePreview>;
  return (
    typeof preview.id === "string" &&
    preview.id.length > 0 &&
    typeof preview.notionUrlIncludes === "string" &&
    Array.isArray(preview.roles) &&
    Array.isArray(preview.changes) &&
    Array.isArray(preview.questions) &&
    (preview.revision === undefined || typeof preview.revision === "string") &&
    (preview.dropQuestionIds === undefined ||
      (Array.isArray(preview.dropQuestionIds) && preview.dropQuestionIds.every((id) => typeof id === "string")))
  );
}
