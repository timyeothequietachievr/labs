import { readFileSync } from "fs";
import path from "path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, PDFFont, PDFPage, rgb } from "pdf-lib";
import { parseInline } from "./cv-inline";
import { cvOutline, type OutlineSection } from "./cv-structure";

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN_X = 36;
const MARGIN_TOP = 43.3;
const MARGIN_BOTTOM = 36;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

const NAME_SIZE = 22;
const HEADING_SIZE = 15;
const ROLE_SIZE = 12.5;
const BODY_SIZE = 11;
const BODY_STEP = 15.2;
const ROLE_STEP = 17.5;
const HEADING_STEP = 22;
const NAME_STEP = 30;

// Every CV heading is bold on screen (CV_HEADING_WEIGHT), so it is bold here too.
// All other text is bold only where the CV marks it bold.
const HEADING_BOLD = true;

const TEXT = rgb(0.07, 0.07, 0.07);
const LINK = rgb(0.07, 0.33, 0.8);

type Run = { text: string; bold: boolean; link?: string };

type Fonts = { regular: PDFFont; bold: PDFFont; supported: Set<number> };

function fontPath(file: string) {
  return path.join(process.cwd(), "src/lib/cv-tool/fonts", file);
}

const SUBSTITUTES: Record<string, string> = {
  "→": "->",
  "←": "<-",
  "⇒": "=>",
  "●": "•",
  "◦": "•",
  "▪": "•",
  "‣": "•",
  "∙": "•",
  "☐": "[ ]",
  "☑": "[x]",
  "✓": "",
  "✔": "",
  "​": "",
  "‌": "",
  "‍": "",
  "﻿": "",
  "️": "",
};

/** Replaces common symbols the font does not contain, so they do not print as empty boxes. */
function printable(text: string, supported: Set<number>) {
  let out = "";
  for (const char of text) {
    const code = char.codePointAt(0)!;
    if (supported.has(code) || /\s/.test(char)) out += char;
    else if (code >= 0xe000 && code <= 0xf8ff) out += "•";
    else out += SUBSTITUTES[char] ?? char;
  }
  return out;
}

function stripInline(text: string) {
  return parseInline(text).map((part) => part.text).join("").replace(/\s+/g, " ").trim();
}

function withLinks(text: string, bold: boolean): Run[] {
  const runs: Run[] = [];
  let cursor = 0;
  for (const match of text.matchAll(/(?:https?:\/\/|(?<![@\w/.])www\.)[^\s)]+/g)) {
    const token = match[0].replace(/[.,;:]+$/, "");
    const index = match.index ?? 0;
    if (index > cursor) runs.push({ text: text.slice(cursor, index), bold });
    runs.push({ text: token, bold, link: token.startsWith("http") ? token : `https://${token}` });
    cursor = index + token.length;
  }
  if (cursor < text.length) runs.push({ text: text.slice(cursor), bold });
  return runs;
}

function parseRuns(input: string, heading = false): Run[] {
  const parts = parseInline(input).map((part) => ({ ...part, bold: heading || Boolean(part.bold) }));
  const runs: Run[] = [];
  for (let i = 0; i < parts.length; ) {
    const { href } = parts[i];
    if (!href || href.startsWith("mailto:")) {
      runs.push(...withLinks(parts[i].text, parts[i].bold));
      i++;
      continue;
    }
    const start = i;
    while (i < parts.length && parts[i].href === href) i++;
    const group = parts.slice(start, i);
    const allBold = group.every((part) => part.bold);
    runs.push(...group.map((part) => ({ text: part.text, bold: part.bold })));
    if (group.map((part) => part.text).join("").trim() !== href) {
      // The printed address follows the label; it is bold only when the whole link is.
      runs.push({ text: " (", bold: allBold }, { text: href, bold: allBold, link: href }, { text: ")", bold: allBold });
    }
  }
  return runs.filter((run) => run.text.length > 0);
}

function runsText(runs: Run[]) {
  return runs.map((run) => run.text).join("");
}

/** Cuts runs by character offsets without losing each character's weight. */
function sliceRuns(runs: Run[], start: number, end = Infinity): Run[] {
  const out: Run[] = [];
  let offset = 0;
  for (const run of runs) {
    const a = Math.max(0, start - offset);
    const b = Math.min(run.text.length, end - offset);
    if (a < b) out.push({ ...run, text: run.text.slice(a, b) });
    offset += run.text.length;
  }
  return out;
}

function trimRuns(runs: Run[]): Run[] {
  const text = runsText(runs);
  const start = text.length - text.trimStart().length;
  return sliceRuns(runs, start, Math.max(start, text.trimEnd().length));
}

function runWidth(run: Run, fonts: Fonts, size: number) {
  const font = run.bold ? fonts.bold : fonts.regular;
  return font.widthOfTextAtSize(run.text, size);
}

function wrapRuns(runs: Run[], fonts: Fonts, size: number, width: number, hang: number) {
  const words: Run[] = [];
  for (const run of runs) {
    const parts = run.text.split(/(\s+)/);
    for (const part of parts) {
      if (!part) continue;
      words.push({ ...run, text: part });
    }
  }

  const lines: Run[][] = [];
  let current: Run[] = [];
  let used = 0;
  let lineWidth = width;

  const pushLine = () => {
    while (current.length && /^\s+$/.test(current[current.length - 1].text)) {
      current.pop();
    }
    if (current.length) lines.push(current);
    current = [];
    used = 0;
    lineWidth = width - hang;
  };

  for (const word of words) {
    const isSpace = /^\s+$/.test(word.text);
    const w = runWidth(word, fonts, size);
    if (isSpace) {
      if (current.length) {
        current.push(word);
        used += w;
      }
      continue;
    }
    if (current.length && used + w > lineWidth) pushLine();
    if (!current.length && w > lineWidth) {
      current.push(word);
      pushLine();
      continue;
    }
    current.push(word);
    used += w;
  }
  pushLine();
  return lines.length ? lines : [[]];
}

function contactRuns(line: string): Run[] {
  const heading = line.match(/^#{1,6}\s+(.+)$/);
  const runs = heading ? parseRuns(heading[1], HEADING_BOLD) : parseRuns(line);
  const text = runsText(runs);
  const match = text.match(/^(Phone|Email|LinkedIn|Portfolio|Writing|Site):\s*/i);
  if (!match) return trimRuns(runs);
  const value = trimRuns(sliceRuns(runs, match[0].length));
  if (/^linkedin$/i.test(match[1])) {
    const scheme = runsText(value).match(/^https?:\/\//)?.[0].length || 0;
    return [...sliceRuns(runs, 0, match[0].length), ...sliceRuns(value, scheme)];
  }
  return value;
}

function looksLikeDates(line: string) {
  return /\b(19|20)\d{2}\b/.test(line) || /\bPresent\b/i.test(line);
}

class Layout {
  doc: PDFDocument;
  fonts: Fonts;
  page: PDFPage;
  top: number;

  constructor(doc: PDFDocument, fonts: Fonts) {
    this.doc = doc;
    this.fonts = fonts;
    this.page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    this.top = MARGIN_TOP;
  }

  remaining() {
    return PAGE_HEIGHT - MARGIN_BOTTOM - this.top;
  }

  keepWithNext(height: number) {
    if (this.remaining() >= height) return;
    this.page = this.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    this.top = MARGIN_TOP;
  }

  private ensure(height: number) {
    if (this.top + height <= PAGE_HEIGHT - MARGIN_BOTTOM) return;
    this.page = this.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    this.top = MARGIN_TOP;
  }

  gap(amount: number) {
    if (this.top <= MARGIN_TOP + 0.5) return;
    this.top += amount;
  }

  drawRuns(runs: Run[], size: number, x: number, step: number) {
    this.ensure(step);
    const ascent = this.fonts.regular.heightAtSize(size, { descender: false });
    const baseline = PAGE_HEIGHT - this.top - ascent;
    let cursor = x;
    for (const run of runs) {
      if (!run.text) continue;
      const font = run.bold ? this.fonts.bold : this.fonts.regular;
      const color = run.link ? LINK : TEXT;
      this.page.drawText(run.text, {
        x: cursor,
        y: baseline,
        size,
        font,
        color,
      });
      const width = font.widthOfTextAtSize(run.text, size);
      if (run.link) {
        this.page.drawLine({
          start: { x: cursor, y: baseline - 1.2 },
          end: { x: cursor + width, y: baseline - 1.2 },
          thickness: 0.6,
          color: LINK,
        });
      }
      cursor += width;
    }
    this.top += step;
  }

  drawWrapped(
    input: string | Run[],
    options: {
      size?: number;
      bold?: boolean;
      hang?: number;
      prefix?: string;
      step?: number;
    } = {},
  ) {
    const size = options.size ?? BODY_SIZE;
    const hang = options.hang ?? 0;
    const step = options.step ?? BODY_STEP;
    const prefix = options.prefix ?? "";
    const runs = [
      // List markers stay regular, as they do on screen.
      ...(prefix ? [{ text: prefix, bold: false }] : []),
      ...(typeof input === "string" ? parseRuns(input, Boolean(options.bold)) : input),
    ].map((run) => ({ ...run, text: printable(run.text, this.fonts.supported) }));
    const lines = wrapRuns(runs, this.fonts, size, CONTENT_WIDTH, hang);
    lines.forEach((line, index) => {
      this.drawRuns(line, size, MARGIN_X + (index === 0 ? 0 : hang), step);
    });
  }
}


function renderMarkdown(markdown: string, layout: Layout) {
  const outline = cvOutline(markdown.replace(/\r/g, ""));
  const { lines, sectionLevel } = outline;
  const sectionsAt = new Map<number, OutlineSection>(outline.sections.map((entry) => [entry.start, entry]));
  const rolesAt = new Map<number, { paired: boolean; first: boolean; outer: boolean }>();
  for (const entry of outline.sections) {
    for (const role of entry.roles) {
      role.headingLines.forEach((line, n) =>
        rolesAt.set(line, { paired: role.paired, first: line === role.start, outer: n === 0 && (!role.paired || role.headingLines.length === 2) }),
      );
    }
  }
  const roleStyle = (outer: boolean) =>
    outer ? { bold: HEADING_BOLD, size: ROLE_SIZE, step: ROLE_STEP } : { bold: HEADING_BOLD };
  let index = 0;

  while (index < lines.length && !lines[index].trim()) index += 1;
  if (index === outline.nameLine) {
    layout.drawWrapped(lines[index].slice(2), { size: NAME_SIZE, bold: HEADING_BOLD, step: NAME_STEP });
    index += 1;
  }

  const contact: Run[][] = [];
  while (index < outline.headerEnd) {
    const line = lines[index].trim();
    if (line) contact.push(contactRuns(line));
    index += 1;
  }
  if (contact.length) {
    layout.drawWrapped(contact.flatMap((runs, i) => (i ? [{ text: "     ", bold: false }, ...runs] : runs)));
    layout.gap(10);
  }

  let section = "";
  let roleOpen = false;
  let code = false;

  while (index < lines.length) {
    const at = index;
    const raw = lines[index];
    const line = raw.trim();
    index += 1;
    if (/^```/.test(line)) {
      code = !code;
      continue;
    }
    if (!line) continue;
    if (code) {
      layout.drawWrapped([{ text: line, bold: false }]);
      continue;
    }

    const opens = sectionsAt.get(at);
    if (opens) {
      section = opens.kind === "experience" ? "Experience" : stripInline(opens.heading);
      roleOpen = false;
      layout.gap(BODY_STEP);
      // Employers kept at the top level have no Experience heading on screen.
      if (opens.explicit) {
        layout.keepWithNext(HEADING_STEP + BODY_STEP * 3);
        layout.drawWrapped(stripInline(opens.heading).toUpperCase(), {
          size: HEADING_SIZE,
          bold: HEADING_BOLD,
          step: HEADING_STEP,
        });
        continue;
      }
    }

    const entry = rolesAt.get(at);
    if (entry?.paired) {
      // Keep the CV's own order of role and company.
      if (entry.first) {
        if (roleOpen) layout.gap(BODY_STEP);
        layout.keepWithNext(BODY_STEP * 3);
      }
      layout.drawWrapped(line.replace(/^#+\s+/, ""), roleStyle(entry.outer));
      roleOpen = true;
      continue;
    }

    if (entry || (line.startsWith(`${"#".repeat(sectionLevel + 1)} `) && section.toLowerCase() !== "experience")) {
      const heading = line.replace(/^#+\s+/, "").trim();
      if (entry) {
        const [title, ...org] = stripInline(heading).split(/\s+[—–-]\s+/);
        if (roleOpen) layout.gap(BODY_STEP);
        layout.keepWithNext(BODY_STEP * 3);
        layout.drawWrapped([{ text: title, bold: HEADING_BOLD }], roleStyle(true));
        const meta: Run[] = org.length ? [{ text: org.join(" – "), bold: HEADING_BOLD }] : [];
        const next = lines[index]?.trim() ?? "";
        if (next && !next.startsWith("#") && !next.startsWith("- ") && looksLikeDates(next)) {
          if (meta.length) meta.push({ text: ", ", bold: false });
          meta.push(...parseRuns(next));
          index += 1;
        }
        if (meta.length) layout.drawWrapped(meta);
      } else {
        if (roleOpen) layout.gap(4);
        layout.drawWrapped(`${stripInline(heading)}:`, { bold: HEADING_BOLD });
      }
      roleOpen = true;
      continue;
    }

    const subheading = line.match(/^#{1,6}\s+(.+)$/);
    if (subheading) {
      layout.keepWithNext(BODY_STEP * 2);
      layout.drawWrapped(subheading[1], { bold: HEADING_BOLD });
      continue;
    }

    if (/^(?:---+|\*\*\*+|___+)$/.test(line)) {
      layout.gap(BODY_STEP / 2);
      continue;
    }

    const item = line.match(/^(?:([-*+•])|(\d+[.)]))\s+(.+)$/);
    if (item) {
      const marker = item[2] ? `${item[2]} ` : /^(writing|speaking)$/i.test(section) ? "• " : "- ";
      layout.drawWrapped(item[3].replace(/^\[([ xX])\]\s+/, "[$1] "), {
        prefix: marker,
        hang: layout.fonts.regular.widthOfTextAtSize(marker, BODY_SIZE),
      });
      continue;
    }

    if (/^\|.*\|$/.test(line)) {
      const cells = line.slice(1, -1).split("|").map((cell) => cell.trim());
      if (cells.every((cell) => /^:?-{3,}:?$/.test(cell))) continue;
      layout.drawWrapped(
        cells.filter(Boolean).flatMap((cell, i) => [...(i ? [{ text: " | ", bold: false }] : []), ...parseRuns(cell)]),
      );
      continue;
    }

    layout.drawWrapped(line.startsWith("> ") ? line.slice(2) : line);
  }
}

export async function markdownToPdf(markdown: string): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const regularBytes = readFileSync(fontPath("AtkinsonHyperlegible-Regular.ttf"));
  const boldBytes = readFileSync(fontPath("AtkinsonHyperlegible-Bold.ttf"));
  const regular = await doc.embedFont(regularBytes, { subset: false, customName: "AtkinsonHyperlegible-Regular" });
  const bold = await doc.embedFont(boldBytes, { subset: false, customName: "AtkinsonHyperlegible-Bold" });
  const supported = new Set(regular.getCharacterSet());
  const { lines, nameLine } = cvOutline(markdown.replace(/\r/g, ""));
  const name = nameLine >= 0 ? lines[nameLine].replace(/^#\s+/, "") : undefined;
  doc.setTitle(name ? `${stripInline(name)} CV` : "CV");
  doc.setCreator("Labs CV tool");

  const layout = new Layout(doc, { regular, bold, supported });
  renderMarkdown(markdown, layout);
  const bytes = await doc.save();
  return Buffer.from(bytes);
}
