import { escapeRegExp } from "@/lib/cv-tool/text";
import { boldOutsideFormatting, boldSpans, removeBold, unwrapBold } from "./inline-emphasis";

export type KeywordPriority = 1 | 2;

export type CvKeyword = {
  text: string;
  priority: KeywordPriority;
  source: "job" | "library" | "highlight";
};

export type KeywordLibraryEntry = {
  id: string;
  url: string;
  urls?: string[];
  requisitionId?: string;
  employer?: string;
  title?: string;
  jd: string;
  keywords: CvKeyword[];
  dismissed?: string[];
  updatedAt: string;
};

export const SEED_PHRASES = [
  "product design",
  "design leadership",
  "design systems",
  "design system",
  "user research",
  "stakeholder management",
  "stakeholders",
  "stakeholder",
  "workshops",
  "workshop",
  "design operations",
  "prototyping",
  "mentoring",
  "critiques",
  "critique",
  "career framework",
  "design quality",
  "roadmap",
  "b2b saas",
  "b2b",
  "saas",
  "hiring",
  "design vision",
  "design direction",
  "ai-powered",
  "design process",
];

const P1_SECTION =
  /\b(need|needs|required|requirement|requirements|must|essential|minimum|qualification|qualifications|bring|you have|you'll need)\b/i;
const P2_SECTION = /\b(nice to have|bonus|preferred|plus|optional|advantage)\b/i;
const P1_SENTENCE = /\b(must|required|essential|non-negotiable|need to|needs to|minimum)\b/i;
const P2_SENTENCE = /\b(nice to have|bonus|preferred|plus|optional|a plus|strong plus)\b/i;

export function normalizeKeyword(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

export function keywordKey(value: string) {
  return normalizeKeyword(value).toLowerCase();
}

function headingLevel(line: string) {
  const markdown = line.match(/^(#{1,3})\s+\S/);
  if (markdown) return markdown[1].length;
  return 0;
}

function sectionPriority(heading: string): KeywordPriority | null {
  if (P2_SECTION.test(heading)) return 2;
  if (P1_SECTION.test(heading)) return 1;
  if (/\b(doing|responsib|role|about the role|what you.ll)\b/i.test(heading)) return 1;
  return null;
}

function sentencePriority(sentence: string, fallback: KeywordPriority): KeywordPriority {
  if (P2_SENTENCE.test(sentence)) return 2;
  if (P1_SENTENCE.test(sentence)) return 1;
  return fallback;
}

function phraseInText(text: string, phrase: string) {
  const re = new RegExp(`\\b${escapeRegExp(phrase)}\\b`, "i");
  return re.test(text);
}

function collectCandidates(jd: string, libraryPhrases: string[]) {
  const found = new Map<string, string>();
  const phrases = [...SEED_PHRASES, ...libraryPhrases]
    .map(normalizeKeyword)
    .filter((phrase) => phrase.length >= 3)
    .sort((a, b) => b.length - a.length);

  for (const phrase of phrases) {
    if (!phraseInText(jd, phrase)) continue;
    const key = keywordKey(phrase);
    if (!found.has(key)) found.set(key, phrase);
  }

  for (const match of jd.matchAll(/\b([^.\n]{3,40}?)\s+experience\b[^\n.]{0,40}\b(?:plus|preferred|nice to have|bonus)\b/gi)) {
    const phrase = normalizeKeyword(match[1] || "").replace(/^[-*]\s*/, "");
    if (phrase.length < 4 || phrase.split(" ").length > 6 || !phraseInText(jd, phrase)) continue;
    const key = keywordKey(phrase);
    if (!found.has(key)) found.set(key, phrase);
  }

  return [...found.values()];
}

export function extractJobKeywords(
  jd: string,
  libraryPhrases: string[] = [],
  highlights: CvKeyword[] = [],
): CvKeyword[] {
  const lines = jd.replace(/\r/g, "").split("\n");
  let section: KeywordPriority = 2;
  const contexts: { text: string; priority: KeywordPriority }[] = [];
  for (const line of lines) {
    if (headingLevel(line) || (/^[A-Z][^.]{0,60}$/.test(line.trim()) && line.trim().split(" ").length <= 8)) {
      const next = sectionPriority(line);
      if (next) section = next;
    }
    contexts.push({ text: line, priority: section });
  }

  const libraryKeys = new Set(libraryPhrases.map(keywordKey));
  const keywords: CvKeyword[] = [];
  for (const phrase of collectCandidates(jd, libraryPhrases)) {
    const hits = contexts.filter((item) => phraseInText(item.text, phrase));
    const priority = hits.some((item) => P2_SENTENCE.test(item.text))
      ? 2
      : hits.some((item) => item.priority === 1 || P1_SENTENCE.test(item.text))
        ? 1
        : 2;
    keywords.push({
      text: phrase,
      priority,
      source: libraryKeys.has(keywordKey(phrase)) ? "library" : "job",
    });
  }

  for (const highlight of highlights) {
    const text = normalizeKeyword(highlight.text);
    if (!text || !phraseInText(jd, text)) continue;
    const existing = keywords.find((item) => keywordKey(item.text) === keywordKey(text));
    if (existing) {
      existing.priority = highlight.priority;
      existing.source = "highlight";
      existing.text = text;
    } else {
      keywords.push({ text, priority: highlight.priority, source: "highlight" });
    }
  }

  const deduped = keywords.filter(
    (keyword) =>
      !keywords.some(
        (other) =>
          other !== keyword &&
          keywordKey(other.text).includes(keywordKey(keyword.text)) &&
          keywordKey(other.text) !== keywordKey(keyword.text),
      ),
  );

  return deduped.sort((a, b) => a.priority - b.priority || a.text.localeCompare(b.text));
}

export function boldKeywordsInMarkdown(markdown: string, keywords: string[]) {
  let text = markdown;
  const ordered = [...keywords].map(normalizeKeyword).filter(Boolean).sort((a, b) => b.length - a.length);
  for (const term of ordered) {
    text = boldOutsideFormatting(text, term);
  }
  return text;
}

/** Removes keyword bold. Occurrences that were already bold in `keepFrom` stay bold. */
export function unboldKeywordsInMarkdown(markdown: string, keywords: string[], keepFrom = "") {
  const kept = new Map<string, string>();
  for (const line of keepFrom.split("\n")) {
    if (line.includes("**")) kept.set(removeBold(line).trim(), line);
  }
  const pattern = keywords.map(normalizeKeyword).filter(Boolean).map(escapeRegExp).join("|");
  if (!pattern) return markdown;
  const isKeyword = new RegExp(`^(?:${pattern})$`, "i");
  return markdown
    .split("\n")
    .map((line) => {
      if (!line.includes("**")) return line;
      const original = kept.get(removeBold(line).trim());
      const keep = new Set(original ? boldSpans(original).map((span) => `${span.at}:${span.text}`) : []);
      return unwrapBold(line, (span) => isKeyword.test(span.text) && !keep.has(`${span.at}:${span.text}`));
    })
    .join("\n");
}

export function libraryPhrases(entries: KeywordLibraryEntry[]) {
  const phrases = new Set<string>();
  for (const entry of entries) {
    for (const keyword of entry.keywords) phrases.add(keyword.text);
  }
  return [...phrases];
}
