import { escapeRegExp } from "./text";

const PROTECTED =
  /(\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\((?:https?:\/\/|mailto:)[^)\s]+\)|https?:\/\/[^\s<>]+|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/gi;

/** Bold a term without inserting emphasis inside existing bold text, links, or addresses. */
export function boldOutsideFormatting(markdown: string, term: string): string {
  const re = new RegExp(`(?<!\\*)\\b(${escapeRegExp(term)})\\b(?!\\*)`, "gi");
  return markdown
    .split(PROTECTED)
    .map((part, index) => {
      if (index % 2 === 0) return part.replace(re, "**$1**");
      const link = part.match(/^\[([^\]\n]+)\]\((.+)\)$/);
      if (link) return `[${boldOutsideFormatting(link[1], term)}](${link[2]})`;
      return part;
    })
    .join("");
}
