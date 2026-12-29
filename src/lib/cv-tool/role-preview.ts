import type { ChangeItem, ConfirmedReview, QuestionItem } from "@/lib/cv-tool/types";

export type RolePreviewBullet = { match: string; line: string };

export type RolePreview = {
  id: string;
  notionUrlIncludes: string;
  roles: { employer: string; bullets: RolePreviewBullet[] }[];
  changes: ChangeItem[];
  questions: QuestionItem[];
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
    Array.isArray(preview.questions)
  );
}
