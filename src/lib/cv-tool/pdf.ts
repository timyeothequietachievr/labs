function pdfEscape(text: string) {
  return text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function wrapLine(line: string, width: number) {
  if (line.length <= width) return [line];
  const words = line.split(/\s+/);
  const rows: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > width) {
      if (current) rows.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) rows.push(current);
  return rows;
}

export function markdownToPdf(markdown: string): Buffer {
  const plainLines = markdown
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .split("\n")
    .flatMap((line) => wrapLine(line || " ", 92));

  const pages: string[][] = [];
  for (let i = 0; i < plainLines.length; i += 52) {
    pages.push(plainLines.slice(i, i + 52));
  }
  if (!pages.length) pages.push([" "]);

  const objects: string[] = [];
  const pageIds: number[] = [];
  let nextId = 3;

  const fontId = nextId + pages.length * 2;
  for (const pageLines of pages) {
    const pageId = nextId++;
    const contentId = nextId++;
    pageIds.push(pageId);
    const contentLines = ["BT", "/F1 10 Tf", "50 780 Td", "14 TL"];
    for (const line of pageLines) {
      contentLines.push(`(${pdfEscape(line)}) '`);
    }
    contentLines.push("ET");
    const stream = contentLines.join("\n");
    objects[pageId] =
      `${pageId} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentId} 0 R /Resources << /Font << /F1 ${fontId} 0 R >> >> >> endobj\n`;
    objects[contentId] =
      `${contentId} 0 obj << /Length ${Buffer.byteLength(stream)} >> stream\n${stream}\nendstream endobj\n`;
  }

  objects[1] = "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n";
  objects[2] =
    `2 0 obj << /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >> endobj\n`;
  objects[fontId] =
    `${fontId} 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n`;

  const maxId = fontId;
  let offset = 9;
  const offsets = [0];
  let body = "%PDF-1.4\n";
  for (let id = 1; id <= maxId; id++) {
    const obj = objects[id];
    offsets[id] = offset;
    body += obj;
    offset += Buffer.byteLength(obj);
  }
  const xrefStart = offset;
  let xref = `xref\n0 ${maxId + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= maxId; id++) {
    xref += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  }
  body += xref;
  body += `trailer << /Size ${maxId + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(body, "utf8");
}
