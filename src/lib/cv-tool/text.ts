const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

export function cleanExtractedText(raw: string): string {
  const joined = raw
    .replace(/\r/g, "")
    .replace(/(\w)-\n(\w)/g, "$1$2")
    .replace(/\u2028/g, "\n");

  const lines = joined.split("\n").map((line) => line.replace(/[ \t]+/g, " ").trim());
  const kept: string[] = [];
  for (const line of lines) {
    if (!line) {
      if (kept.length && kept[kept.length - 1] !== "") kept.push("");
      continue;
    }
    if (/^page\s+of\s+\d+$/i.test(line)) continue;
    if (/^\d+$/.test(line) && line.length <= 2) continue;
    kept.push(line);
  }
  return kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function dateSortKey(dates: string): number {
  const present = /present|current|now/i.test(dates);
  const matches = [...dates.matchAll(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{4})/gi)];
  const years = [...dates.matchAll(/\b(19|20)\d{2}\b/g)].map((m) => Number(m[0]));
  if (present) {
    const start = matches[0];
    const startYear = start ? Number(start[2]) : years[0] || 0;
    const startMonth = start ? MONTHS[start[1].slice(0, 3).toLowerCase()] || 1 : 1;
    return 900000 + startYear * 12 + startMonth;
  }
  const end = matches[matches.length - 1];
  if (end) {
    const month = MONTHS[end[1].slice(0, 3).toLowerCase()] || 12;
    return Number(end[2]) * 12 + month;
  }
  const year = years[years.length - 1] || 0;
  return year * 12;
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function normalizeUrl(url: string): string {
  const trimmed = url.replace(/[),.;]+$/, "");
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}
