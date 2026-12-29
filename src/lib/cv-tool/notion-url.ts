export function normalizeNotionId(id: string) {
  const raw = id.replace(/-/g, "").toLowerCase();
  return `${raw.slice(0, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}-${raw.slice(16, 20)}-${raw.slice(20)}`;
}

function idFromSegment(segment: string): string | null {
  const match = segment.match(
    /(?:^|-)([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}|[a-f0-9]{32})$/i,
  );
  return match ? normalizeNotionId(match[1]) : null;
}

/** Extract a database or page ID from notion.so, notion.site, or app.notion.com links. */
export function parseNotionId(input: string): string | null {
  const raw = input.trim();
  if (/^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(raw)) {
    return normalizeNotionId(raw);
  }
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase();
    const allowed = ["notion.so", "notion.site", "notion.com"].some(
      (domain) => host === domain || host.endsWith(`.${domain}`),
    );
    if (!allowed || (url.protocol !== "https:" && url.protocol !== "http:")) return null;
    // A database link with ?p= opens a specific row.
    const peek = url.searchParams.get("p");
    if (peek) {
      const peekId = idFromSegment(peek);
      if (peekId) return peekId;
    }
    const segments = url.pathname.split("/").filter(Boolean);
    for (let i = segments.length - 1; i >= 0; i--) {
      const id = idFromSegment(decodeURIComponent(segments[i]));
      if (id) return id;
    }
  } catch {
    return null;
  }
  return null;
}

/** ID of a Notion link. Unlike parseNotionId, bare IDs and non-Notion links are ignored. */
export function notionPageIdFromUrl(input: string): string | null {
  const raw = input.trim();
  if (!/^https?:\/\//i.test(raw)) return null;
  return parseNotionId(raw);
}
