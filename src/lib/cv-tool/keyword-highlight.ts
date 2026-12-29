import { escapeRegExp } from "@/lib/cv-tool/text";
import { keywordKey } from "@/lib/cv-tool/keywords";

export const PRIORITY_1_HIGHLIGHT = "#f5c84b";
export const PRIORITY_2_HIGHLIGHT = "#dceefb";

export type HighlightKeyword = {
  text: string;
  priority?: 1 | 2 | null;
};

export type HighlightPart = {
  text: string;
  priority: 1 | 2 | null;
};

export function priorityHighlight(priority: 1 | 2 | null | undefined) {
  if (priority === 1) return PRIORITY_1_HIGHLIGHT;
  if (priority === 2) return PRIORITY_2_HIGHLIGHT;
  return undefined;
}

export function splitKeywordHighlights(text: string, keywords: HighlightKeyword[]): HighlightPart[] {
  const ranked = keywords
    .filter((keyword) => keyword.priority === 1 || keyword.priority === 2)
    .map((keyword) => ({ text: keyword.text.trim(), priority: keyword.priority as 1 | 2 }))
    .filter((keyword) => keyword.text)
    .sort((a, b) => b.text.length - a.text.length);
  if (!ranked.length) return [{ text, priority: null }];

  const re = new RegExp(`\\b(${ranked.map((keyword) => escapeRegExp(keyword.text)).join("|")})\\b`, "gi");
  const parts: HighlightPart[] = [];
  let last = 0;
  for (const match of text.matchAll(re)) {
    const index = match.index ?? 0;
    if (index > last) parts.push({ text: text.slice(last, index), priority: null });
    const found = ranked.find((keyword) => keywordKey(keyword.text) === keywordKey(match[0]));
    parts.push({ text: match[0], priority: found?.priority ?? null });
    last = index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), priority: null });
  return parts.length ? parts : [{ text, priority: null }];
}
