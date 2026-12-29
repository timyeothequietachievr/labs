import { notionPageIdFromUrl } from "@/lib/cv-tool/notion-url";

const NOTION_KEY_PREFIX = "https://www.notion.so/";

export function isNotionRoleUrl(normalized: string) {
  return normalized.startsWith(NOTION_KEY_PREFIX) && Boolean(notionPageIdFromUrl(normalized));
}

export type RoleIdentity = {
  requisitionId: string;
  employer: string;
  title: string;
};

const TITLE_WORDS = new Set([
  "a",
  "ai",
  "and",
  "core",
  "design",
  "designer",
  "engineering",
  "experience",
  "for",
  "inventory",
  "manager",
  "of",
  "product",
  "retail",
  "senior",
  "staff",
  "the",
  "we",
  "work",
  "you",
  "your",
]);

function clean(value: string) {
  return value.replace(/\s+/g, " ").replace(/[.,;:]+$/g, "").trim();
}

function firstLine(jd: string) {
  return (
    jd
      .replace(/\r/g, "")
      .split("\n")
      .map((line) => line.replace(/^#+\s*/, "").trim())
      .find(Boolean) || ""
  );
}

export function normalizeRoleUrl(url: string) {
  const trimmed = url.trim();
  if (!trimmed) return "";
  // Every link to the same Notion page, whatever its host, slug or query, is one key.
  const notionId = notionPageIdFromUrl(trimmed);
  if (notionId) return `${NOTION_KEY_PREFIX}${notionId}`;
  try {
    const parsed = new URL(trimmed);
    parsed.hash = "";
    parsed.hostname = parsed.hostname.toLowerCase();
    const path = parsed.pathname.replace(/\/+$/, "");
    return `${parsed.protocol}//${parsed.hostname}${path}${parsed.search}`;
  } catch {
    return trimmed.replace(/\/+$/, "");
  }
}

export function requisitionIdFromJd(jd: string) {
  const match = jd.match(
    /\b(?:requisition(?:\s*(?:id|number|no\.?))?|req(?:uisition)?\s*(?:id|number|no\.?|#)|job\s*(?:id|number|requisition))\s*[:#]?\s*([A-Za-z0-9][A-Za-z0-9._/-]{1,40})/i,
  );
  return match?.[1]?.trim() || "";
}

export function titleFromJd(jd: string) {
  const line = firstLine(jd);
  const at = line.match(/^(.+?)\s+@\s+.+$/);
  return clean(at ? at[1] : line);
}

export function employerFromJd(jd: string) {
  const line = firstLine(jd);
  const at = line.match(/^.+?\s+@\s+(.+)$/);
  if (at) return clean(at[1]);
  const labeled = jd.match(/\b(?:company|employer|organisation|organization)\s*[:\-]\s*([^\n]+)/i);
  if (labeled) return clean(labeled[1]);

  const counts = new Map<string, { label: string; count: number }>();
  for (const word of jd.match(/\b[A-Z][A-Za-z]{2,}\b/g) || []) {
    const key = word.toLowerCase();
    if (TITLE_WORDS.has(key)) continue;
    const current = counts.get(key);
    if (current) current.count += 1;
    else counts.set(key, { label: word, count: 1 });
  }
  const ranked = [...counts.values()].filter((item) => item.count >= 2).sort((a, b) => b.count - a.count);
  if (!ranked.length) return "";
  if (ranked[1] && ranked[1].count === ranked[0].count) return "";
  return ranked[0].label;
}

export function roleIdentityFromJd(jd: string): RoleIdentity {
  return {
    requisitionId: requisitionIdFromJd(jd),
    employer: employerFromJd(jd),
    title: titleFromJd(jd),
  };
}

export function sameText(left: string, right: string) {
  return clean(left).toLowerCase() === clean(right).toLowerCase() && Boolean(clean(left));
}

export function sameEmployer(left: string, right: string) {
  const normalize = (value: string) =>
    clean(value)
      .toLowerCase()
      .replace(/[.,]/g, "")
      .replace(/\b(incorporated|inc|llc|ltd|limited|corp|corporation|company|co)\b/g, "")
      .replace(/\s+/g, " ")
      .trim();
  const a = normalize(left);
  const b = normalize(right);
  if (!a || !b) return false;
  return a === b || a.startsWith(`${b} `) || b.startsWith(`${a} `);
}
