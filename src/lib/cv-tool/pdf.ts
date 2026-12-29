import { readFileSync } from "fs";
import path from "path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, PDFFont, PDFPage, rgb } from "pdf-lib";
import { cvOutline, splitTenure, stripEmphasis, type OutlineRole, type OutlineSection } from "./cv-structure";

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN_X = 36;
const MARGIN_TOP = 43.3;
const MARGIN_BOTTOM = 36;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

const NAME_SIZE = 24;
const HEADING_SIZE = 18;
const BODY_SIZE = 12;
const BODY_STEP = 16.55;
const HEADING_STEP = 24.7;
const NAME_STEP = 32.9;

const TEXT = rgb(0.07, 0.07, 0.07);
const LINK = rgb(0.07, 0.33, 0.8);

type Run = { text: string; bold: boolean; link?: string };

type Fonts = { regular: PDFFont; bold: PDFFont };

function fontPath(file: string) {
  return path.join(process.cwd(), "src/lib/cv-tool/fonts", file);
}

function cleanInline(text: string) {
  return text
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, "$1 ($2)")
    .replace(/\[([^\]]+)\]\(mailto:[^)]+\)/g, "$1")
    .replace(/(^|[^\p{L}\p{N}_])_([^_\n]+)_(?=$|[^\p{L}\p{N}_])/gu, "$1$2")
    .replace(/~~([^~]+)~~/g, "$1")
    .replace(/<\/?u>/g, "")
    .replace(/`([^`]+)`/g, "$1");
}

function stripInline(text: string) {
  return cleanInline(text).replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
}

function parseRuns(input: string, forceBold = false): Run[] {
  input = cleanInline(input);
  const runs: Run[] = [];
  const pattern = /(\*\*[^*]+\*\*|https?:\/\/[^\s)]+|www\.[^\s)]+)/g;
  let cursor = 0;
  for (const match of input.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > cursor) {
      runs.push({ text: input.slice(cursor, index), bold: forceBold });
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      runs.push({ text: token.slice(2, -2), bold: true });
    } else {
      runs.push({
        text: token,
        bold: forceBold,
        link: token.startsWith("http") ? token : `https://${token}`,
      });
    }
    cursor = index + token.length;
  }
  if (cursor < input.length) {
    runs.push({ text: input.slice(cursor), bold: forceBold });
  }
  return runs.filter((run) => run.text.length > 0);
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

function contactText(line: string) {
  const match = line.match(/^(Phone|Email|LinkedIn|Portfolio|Writing|Site):\s*(.*)$/i);
  if (!match) return line.trim();
  const label = match[1];
  const value = match[2].replace(/\s+/g, " ").trim();
  if (/^linkedin$/i.test(label)) {
    return `LinkedIn: ${value.replace(/^https?:\/\//, "")}`;
  }
  return value;
}

function looksLikeDates(line: string) {
  return /\b(19|20)\d{2}\b/.test(line) || /\bPresent\b/i.test(line);
}

function isDegreeLine(line: string) {
  return /^(Bachelor|Master|Doctor|Certificate|Diploma|B\.|M\.|Ph\.?D)/i.test(stripInline(line));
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
    text: string,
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
      ...(prefix ? [{ text: prefix, bold: Boolean(options.bold) }] : []),
      ...parseRuns(text, Boolean(options.bold)),
    ];
    const lines = wrapRuns(runs, this.fonts, size, CONTENT_WIDTH, hang);
    lines.forEach((line, index) => {
      this.drawRuns(line, size, MARGIN_X + (index === 0 ? 0 : hang), step);
    });
  }
}

function roleText(line: string) {
  const heading = line.replace(/^#+\s+/, "");
  return splitTenure(heading)?.text || stripEmphasis(heading).replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
}

function renderMarkdown(markdown: string, layout: Layout) {
  const outline = cvOutline(markdown.replace(/\r/g, ""));
  const { lines, sectionLevel } = outline;
  const sectionsAt = new Map<number, OutlineSection>(outline.sections.map((entry) => [entry.start, entry]));
  const rolesAt = new Map<number, { role: OutlineRole; first: boolean }>();
  for (const entry of outline.sections) {
    for (const role of entry.roles) {
      for (const line of role.headingLines) rolesAt.set(line, { role, first: line === role.start });
    }
  }
  let index = 0;
  let name = "";

  while (index < lines.length && !lines[index].trim()) index += 1;
  if (index === outline.nameLine) {
    name = stripInline(lines[index].slice(2));
    index += 1;
  }

  const contact: string[] = [];
  while (index < outline.headerEnd) {
    const line = lines[index].trim();
    if (line) contact.push(contactText(line));
    index += 1;
  }

  if (name) {
    layout.drawWrapped(name, { size: NAME_SIZE, bold: true, step: NAME_STEP });
  }
  if (contact.length) {
    layout.drawWrapped(contact.join("     "), { size: BODY_SIZE });
    layout.gap(10);
  }

  let section = "";
  let roleOpen = false;

  const flushRoleMeta = (org: string, dates: string) => {
    const meta = [org, dates].filter(Boolean).join(", ");
    if (meta) layout.drawWrapped(meta);
  };

  while (index < lines.length) {
    const at = index;
    const raw = lines[index];
    const line = raw.trim();
    index += 1;
    if (!line) continue;

    const opens = sectionsAt.get(at);
    if (opens) {
      section = opens.kind === "experience" ? "Experience" : stripInline(opens.heading);
      roleOpen = false;
      layout.gap(BODY_STEP);
      layout.drawWrapped(section.toUpperCase(), {
        size: HEADING_SIZE,
        bold: true,
        step: HEADING_STEP,
      });
      if (opens.explicit) continue;
    }

    const entry = rolesAt.get(at);
    if (entry?.role.paired) {
      // Keep the baseline's order; the role is bold and the company is plain.
      const heading = stripInline(line.replace(/^#+\s+/, ""));
      if (entry.first) {
        if (roleOpen) layout.gap(BODY_STEP);
        layout.keepWithNext(BODY_STEP * 3);
      }
      const isTitle = roleText(line) === entry.role.title;
      layout.drawWrapped(heading, { bold: isTitle });
      roleOpen = true;
      continue;
    }

    if (entry || (line.startsWith(`${"#".repeat(sectionLevel + 1)} `) && section.toLowerCase() !== "experience")) {
      const heading = entry ? line.replace(/^#+\s+/, "").trim() : line.slice(sectionLevel + 2).trim();
      if (section.toLowerCase() === "experience") {
        const [title, org] = heading.split(/\s+[—–-]\s+/);
        if (roleOpen) layout.gap(BODY_STEP);
        layout.keepWithNext(BODY_STEP * 3);
        layout.drawWrapped(stripInline(title || heading), { bold: true });
        let dates = "";
        const next = lines[index]?.trim() ?? "";
        if (next && !next.startsWith("#") && !next.startsWith("- ") && looksLikeDates(next)) {
          dates = next;
          index += 1;
        }
        flushRoleMeta(stripInline(org || ""), dates);
        roleOpen = true;
      } else {
        if (roleOpen) layout.gap(4);
        layout.drawWrapped(`${stripInline(heading)}:`, { bold: true });
        roleOpen = true;
      }
      continue;
    }

    const subheading = line.match(/^#{1,6}\s+(.+)$/);
    if (subheading) {
      layout.keepWithNext(BODY_STEP * 2);
      layout.drawWrapped(stripInline(subheading[1]), { bold: true });
      continue;
    }

    const numbered = line.match(/^(\d+[.)])\s+(.+)$/);
    if (numbered) {
      const marker = `${numbered[1]} `;
      layout.drawWrapped(numbered[2], {
        prefix: marker,
        hang: layout.fonts.regular.widthOfTextAtSize(marker, BODY_SIZE),
      });
      continue;
    }

    if (line.startsWith("- ")) {
      const bullet = line.slice(2).trim();
      const boldBullet =
        section.toLowerCase() === "education" && isDegreeLine(bullet);
      const marker = /^(writing|speaking)$/i.test(section) ? "• " : "- ";
      layout.drawWrapped(bullet, {
        bold: boldBullet,
        prefix: marker,
        hang: layout.fonts.regular.widthOfTextAtSize(marker, BODY_SIZE),
      });
      continue;
    }

    if (section.toLowerCase() === "education" && isDegreeLine(line)) {
      layout.drawWrapped(line, { bold: true });
      continue;
    }

    layout.drawWrapped(line);
  }
}

export async function markdownToPdf(markdown: string): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const regular = await doc.embedFont(readFileSync(fontPath("RobotoCondensed-Regular.ttf")), {
    subset: false,
  });
  const bold = await doc.embedFont(readFileSync(fontPath("RobotoCondensed-Bold.ttf")), {
    subset: false,
  });
  const { lines, nameLine } = cvOutline(markdown.replace(/\r/g, ""));
  const name = nameLine >= 0 ? lines[nameLine].replace(/^#\s+/, "") : undefined;
  doc.setTitle(name ? `${stripInline(name)} CV` : "CV");
  doc.setCreator("Labs CV tool");

  const layout = new Layout(doc, { regular, bold });
  renderMarkdown(markdown, layout);
  const bytes = await doc.save();
  return Buffer.from(bytes);
}
