const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ensp: " ",
  emsp: " ",
  thinsp: " ",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  hellip: "…",
  bull: "•",
  middot: "·",
  copy: "©",
  reg: "®",
  trade: "™",
};

const HTML_TAG = /<\/?[a-z][\w:-]*\b[^>]*>/i;
const ENCODED_HTML_TAG = /&lt;\/?[a-z][\w:-]*\b/i;

function codePoint(value: number) {
  if (!Number.isFinite(value) || value < 0 || value > 0x10ffff) return "";
  if (value >= 0xd800 && value <= 0xdfff) return "";
  return String.fromCodePoint(value);
}

export function decodeHtmlEntities(value: string) {
  let current = value;
  for (let pass = 0; pass < 3; pass += 1) {
    const next = current.replace(
      /&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi,
      (match, entity: string) => {
        if (entity[0] === "#") {
          const hex = entity[1] === "x" || entity[1] === "X";
          const valueNumber = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
          return codePoint(valueNumber) || match;
        }
        return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
      },
    );
    if (next === current) break;
    current = next;
  }
  return current;
}

function looksLikeHtml(value: string) {
  return HTML_TAG.test(value) || ENCODED_HTML_TAG.test(value);
}

function unwrapListItems(lines: string[]) {
  const out: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line !== "-") {
      out.push(line);
      continue;
    }
    let next = index + 1;
    while (next < lines.length && !lines[next]) next += 1;
    if (next < lines.length && lines[next] !== "-" && !lines[next].startsWith("- ")) {
      out.push(`- ${lines[next]}`);
      index = next;
      continue;
    }
    if (next < lines.length) continue;
  }
  return out;
}

function looksLikeSectionHeading(line: string) {
  if (!line || line.startsWith("#") || line.startsWith("- ")) return false;
  if (line.length > 72 || line.split(" ").length > 10) return false;
  if (/[.!?]$/.test(line) || !/[A-Za-z]/.test(line)) return false;
  return line.endsWith(":") || /^[A-Z][\w'’/+-]*(?:\s+[A-Z][\w'’/+-]*){0,8}$/.test(line);
}

function promoteSectionHeadings(lines: string[]) {
  return lines.map((line, index) => {
    if (index === 0 || !looksLikeSectionHeading(line)) return line;
    const previousBlank = !lines[index - 1];
    let next = index + 1;
    while (next < lines.length && !lines[next]) next += 1;
    if (!previousBlank || next >= lines.length) return line;
    return `## ${line}`;
  });
}

function collapseBlankLines(lines: string[]) {
  const out: string[] = [];
  for (const line of lines) {
    if (!line) {
      if (out.length && out[out.length - 1] !== "") out.push("");
      continue;
    }
    out.push(line);
  }
  while (out[0] === "") out.shift();
  while (out[out.length - 1] === "") out.pop();
  return out;
}

function htmlToStructuredText(html: string) {
  const text = decodeHtmlEntities(html)
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<h1\b[^>]*>/gi, "\n\n# ")
    .replace(/<h2\b[^>]*>/gi, "\n\n## ")
    .replace(/<h3\b[^>]*>/gi, "\n\n### ")
    .replace(/<\/h[1-6]>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "\n- ")
    .replace(/<\/li>/gi, "\n")
    .replace(/<\/(p|div|section|article|header|footer|blockquote|tr|ul|ol|table|h[4-6])>/gi, "\n\n")
    .replace(/<(p|div|section|article|ul|ol|table|tr|blockquote)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/\u00a0/g, " ");

  const lines = unwrapListItems(
    collapseBlankLines(
      text
        .replace(/\r/g, "")
        .split("\n")
        .map((line) => line.replace(/[ \t]+/g, " ").trim()),
    ),
  );

  return promoteSectionHeadings(collapseBlankLines(lines)).join("\n");
}

/** Turn fetched or saved job-description HTML into readable headings, paragraphs, and lists. */
export function formatJobDescription(raw: string) {
  const source = raw.replace(/\r/g, "");
  if (!source.trim()) return source;
  if (!looksLikeHtml(source)) return decodeHtmlEntities(source);
  return htmlToStructuredText(source);
}
