/** Inline formatting shared by the on-screen CV and the PDF export, so both show the same bold text. */

/** Weight class for every CV heading on screen. The PDF draws the same headings in bold. */
export const CV_HEADING_WEIGHT = "font-bold";

export type InlinePart = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  underline?: boolean;
  code?: boolean;
  href?: string;
};

export function parseInline(text: string, style: Omit<InlinePart, "text"> = {}): InlinePart[] {
  const out: InlinePart[] = [];
  const pattern =
    /(\*\*[^*]+(?:\*(?!\*)[^*]*)*\*\*|~~[^~]+~~|`[^`]+`|<u>.*?<\/u>|\[[^\]\n]+\]\((?:https?:\/\/|mailto:)[^)\s]+\)|(?<![\p{L}\p{N}_])_[^_\n]+_(?![\p{L}\p{N}_])|(?<![\p{L}\p{N}*])\*[^*\n]+\*(?![\p{L}\p{N}*]))/gu;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > last) out.push({ ...style, text: text.slice(last, index) });
    const token = match[0];
    if (token.startsWith("**")) {
      out.push(...parseInline(token.slice(2, -2), { ...style, bold: true }));
    } else if (token.startsWith("~~")) {
      out.push(...parseInline(token.slice(2, -2), { ...style, strike: true }));
    } else if (token.startsWith("`")) {
      out.push({ ...style, code: true, text: token.slice(1, -1) });
    } else if (token.startsWith("<u>")) {
      out.push(...parseInline(token.slice(3, -4), { ...style, underline: true }));
    } else if (token.startsWith("[")) {
      const link = token.match(/^\[([^\]]+)\]\((.+)\)$/)!;
      out.push(...parseInline(link[1], { ...style, href: link[2] }));
    } else {
      out.push(...parseInline(token.slice(1, -1), { ...style, italic: true }));
    }
    last = index + token.length;
  }
  if (last < text.length) out.push({ ...style, text: text.slice(last) });
  return out;
}
