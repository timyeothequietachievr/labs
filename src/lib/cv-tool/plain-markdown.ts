/**
 * Reduce Markdown to the line structure the job description view renders
 * ("# " headings and "- " bullets) with plain wording inside each line.
 */

export function stripInlineMarkdown(value: string) {
  return value
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\((?:[^()\s]|\([^)]*\))*(?:\s+"[^"]*")?\)/g, "$1")
    .replace(/<((?:https?:\/\/|mailto:)[^>\s]+)>/g, "$1")
    .replace(/<\/?(?:u|b|i|em|strong|span|mark|s)(?:\s[^>]*)?>/gi, "")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/(\*\*\*|\*\*|__)(?=\S)(.+?)(?<=\S)\1/g, "$2")
    .replace(/~~(?=\S)(.+?)(?<=\S)~~/g, "$1")
    .replace(/(^|[^\w*])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?![\w*])/g, "$1$2")
    .replace(/(^|[^\w/])_(?=[^\s_])([^_\n]*?[^\s_]|[^\s_])_(?![\w/])/g, "$1$2")
    .replace(/\\([\\`*_{}[\]()#+\-.!>~|])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

const HEADING = /^\\?(#{1,6})(?:\\#)*\s+(.+?)(?:\s+#+)?$/;
const BULLET = /^(?:\\?[-*+]|[•◦▪‣●·])\s+(?:\\?\[[ xX]?\\?\]\s*)?(.+)$/;
const RULE = /^(?:[-*_=]\s*){3,}$/;
const FENCE = /^(?:```|~~~)/;
const TABLE_RULE = /^\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?$/;
const BOLD_LINE = /^(?:\*\*|__)[^*_].*(?:\*\*|__):?$/;

export type JdBlockKind = "heading" | "li" | "p";

export function isHeadingLike(text: string) {
  return (
    text.length > 0 &&
    text.length <= 80 &&
    text.split(" ").length <= 12 &&
    /\p{L}/u.test(text) &&
    !/[.!,;]$/.test(text)
  );
}

/** Job description headings sit below the page title, so they use levels 2 and 3. */
export function jdHeading(text: string, level = 2) {
  return `${level >= 3 ? "###" : "##"} ${text}`;
}

/** Convert one line of plain or Markdown text into a job description line. */
export function jdLine(raw: string, kind: JdBlockKind = "p", level = 2) {
  let line = raw.trim();
  if (!line || FENCE.test(line) || RULE.test(line)) return "";
  if (line.includes("|") && TABLE_RULE.test(line)) return "";

  const heading = line.match(HEADING);
  if (heading && kind !== "li") {
    const text = stripInlineMarkdown(heading[2]);
    return text ? jdHeading(text, kind === "heading" ? level : Number(heading[1].length)) : "";
  }
  if (kind === "heading") {
    const text = stripInlineMarkdown(line);
    return text ? jdHeading(text, level) : "";
  }

  line = line.replace(/^(?:>\s*)+/, "");
  const bullet = line.match(BULLET);
  if (bullet && kind === "p") {
    const text = stripInlineMarkdown(bullet[1]);
    return text ? `- ${text}` : "";
  }
  if (/^\|.*\|$/.test(line)) {
    return line
      .slice(1, -1)
      .split(/(?<!\\)\|/)
      .map(stripInlineMarkdown)
      .filter(Boolean)
      .join(" · ");
  }

  const text = stripInlineMarkdown(line);
  if (!text) return "";
  if (kind === "li") return `- ${text}`;
  if (BOLD_LINE.test(line) && !line.slice(2, -3).includes("**") && isHeadingLike(text)) {
    return jdHeading(text, level);
  }
  return text;
}
