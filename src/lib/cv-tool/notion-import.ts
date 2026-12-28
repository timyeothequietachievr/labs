import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { extractText, getDocumentProxy } from "unpdf";

const NOTION_VERSION = "2022-06-28";
const MAX_FILE_BYTES = 15 * 1024 * 1024;

type RichText = {
  plain_text?: string;
  href?: string | null;
  annotations?: {
    bold?: boolean;
    italic?: boolean;
    strikethrough?: boolean;
    underline?: boolean;
    code?: boolean;
  };
};

type NotionFile = {
  type?: string;
  name?: string;
  file?: { url?: string; name?: string };
  external?: { url?: string };
};

type Property = {
  type?: string;
  title?: RichText[];
  rich_text?: RichText[];
  files?: NotionFile[];
};

type NotionPage = {
  id: string;
  url?: string;
  archived?: boolean;
  in_trash?: boolean;
  properties?: Record<string, Property>;
};

type BlockPayload = NotionFile & {
  rich_text?: RichText[];
  cells?: RichText[][];
  title?: string;
  synced_from?: { block_id?: string } | null;
  caption?: RichText[];
  checked?: boolean;
};

type NotionBlock = {
  id: string;
  type: string;
  has_children?: boolean;
  archived?: boolean;
  in_trash?: boolean;
  [key: string]: unknown;
};

type ListResponse<T> = {
  results?: T[];
  has_more?: boolean;
  next_cursor?: string | null;
};

export type NotionCvChoice = { id: string; title: string };

export type NotionCvResult =
  | { text: string; title: string }
  | { choices: NotionCvChoice[] };

export class NotionCvError extends Error {
  constructor(
    message: string,
    public status = 422,
  ) {
    super(message);
  }
}

class NotionApiError extends NotionCvError {
  constructor(
    message: string,
    public notionStatus: number,
  ) {
    super(message, notionStatus === 404 || notionStatus === 400 ? 404 : 502);
  }
}

function normalizeId(id: string) {
  const raw = id.replace(/-/g, "").toLowerCase();
  return `${raw.slice(0, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}-${raw.slice(16, 20)}-${raw.slice(20)}`;
}

function idFromSegment(segment: string): string | null {
  const match = segment.match(
    /(?:^|-)([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}|[a-f0-9]{32})$/i,
  );
  return match ? normalizeId(match[1]) : null;
}

/** Extract a database or page ID from notion.so, notion.site, or app.notion.com links. */
export function parseNotionId(input: string): string | null {
  const raw = input.trim();
  if (/^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(raw)) {
    return normalizeId(raw);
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

function plain(rt: RichText[] | undefined) {
  return (rt || []).map((item) => item.plain_text || "").join("");
}

function markdown(rt: RichText[] | undefined) {
  // Merge adjacent runs with the same formatting so emphasis markers stay balanced.
  const runs: RichText[] = [];
  for (const item of rt || []) {
    const previous = runs[runs.length - 1];
    if (
      previous &&
      (previous.href || "") === (item.href || "") &&
      JSON.stringify(previous.annotations || {}) === JSON.stringify(item.annotations || {})
    ) {
      previous.plain_text = (previous.plain_text || "") + (item.plain_text || "");
    } else {
      runs.push({ ...item });
    }
  }
  return runs
    .map((item) =>
      (item.plain_text || "")
        .split("\n")
        .map((text) => {
          if (!text.trim()) return text;
          const leading = text.match(/^\s*/)?.[0] || "";
          const trailing = text.match(/\s*$/)?.[0] || "";
          let core = text.trim();
          const a = item.annotations || {};
          if (a.code) core = `\`${core}\``;
          if (a.italic) core = `_${core}_`;
          if (a.bold) core = `**${core}**`;
          if (a.strikethrough) core = `~~${core}~~`;
          if (a.underline) core = `<u>${core}</u>`;
          if (item.href && /^(https?:\/\/|mailto:)/i.test(item.href)) {
            const href = item.href;
            const plainCore = text.trim();
            if (plainCore !== href && `mailto:${plainCore}` !== href) core = `[${core}](${href})`;
          }
          return `${leading}${core}${trailing}`;
        })
        .join("\n"),
    )
    .join("")
    .trim();
}

function pageTitle(page: NotionPage) {
  for (const prop of Object.values(page.properties || {})) {
    if (prop.type === "title") return plain(prop.title).trim() || "Untitled";
  }
  return "Untitled";
}

function payload(block: NotionBlock): BlockPayload {
  return (block[block.type] || {}) as BlockPayload;
}

function isCvTitle(title: string) {
  return /\b(?:cv|cvs|résumé|resume|curriculum vitae)\b/i.test(title);
}

function isTailoredTitle(title: string) {
  return /\btailored\b/i.test(title);
}

function privateAddress(address: string): boolean {
  if (isIP(address) === 4) {
    const [a, b] = address.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  if (isIP(address) === 6) {
    // Only globally routable IPv6 addresses.
    return !/^[23]/i.test(address);
  }
  return true;
}

async function downloadFile(fileUrl: string): Promise<{ bytes: Uint8Array; mime: string }> {
  let current = fileUrl;
  for (let redirects = 0; redirects < 5; redirects++) {
    const url = new URL(current);
    if (url.protocol !== "https:") throw new Error("Unsupported attachment URL.");
    const host = url.hostname.replace(/^\[|\]$/g, "");
    const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
    if (!addresses.length || addresses.some((entry) => privateAddress(entry.address))) {
      throw new Error("Unsupported attachment URL.");
    }
    // Notion file links are pre-signed. Never send the integration token to file hosts.
    const res = await fetch(url, {
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) throw new Error("Could not download the Notion attachment.");
      current = new URL(location, url).toString();
      continue;
    }
    if (!res.ok) throw new Error(`Could not download the Notion attachment (${res.status}).`);
    if (Number(res.headers.get("content-length") || 0) > MAX_FILE_BYTES) {
      throw new Error("The Notion attachment is too large.");
    }
    const reader = res.body?.getReader();
    if (!reader) throw new Error("The Notion attachment is empty.");
    const parts: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_FILE_BYTES) {
        await reader.cancel();
        throw new Error("The Notion attachment is too large.");
      }
      parts.push(value);
    }
    return {
      bytes: new Uint8Array(Buffer.concat(parts)),
      mime: (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase(),
    };
  }
  throw new Error("Too many redirects while downloading the Notion attachment.");
}

function attachment(file: NotionFile) {
  const url = file.file?.url || file.external?.url || "";
  let fallback = "";
  try {
    fallback = decodeURIComponent(new URL(url).pathname.split("/").pop() || "");
  } catch {
    // Missing or invalid URLs are skipped by the caller.
  }
  return { url, name: (file.name || file.file?.name || fallback).toLowerCase() };
}

async function extractAttachment(file: NotionFile, pdfBlock = false): Promise<string> {
  const { url, name } = attachment(file);
  if (!url) return "";
  const supported = pdfBlock || /\.(pdf|txt|md|markdown|mdcv)$/i.test(name);
  if (!supported && /\.[a-z0-9]{2,5}$/i.test(name)) return "";
  const { bytes, mime } = await downloadFile(url);
  if (pdfBlock || name.endsWith(".pdf") || mime === "application/pdf") {
    const pdf = await getDocumentProxy(bytes);
    const { text } = await extractText(pdf, { mergePages: true });
    return text
      .replace(/\r\n/g, "\n")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }
  if (supported || mime === "text/plain" || mime === "text/markdown") {
    return new TextDecoder("utf-8").decode(bytes).trim();
  }
  return "";
}

export async function loadCvFromNotion(input: string, selectedPageId?: string): Promise<NotionCvResult> {
  const id = parseNotionId(input);
  if (!id) throw new NotionCvError("Paste a valid Notion database or page URL.", 400);

  const token =
    process.env.NOTION_INTEGRATION_TOKEN ||
    process.env.NOTION_API_KEY ||
    process.env.NOTION_TOKEN;
  if (!token) {
    throw new NotionCvError(
      "Notion is not configured. Set NOTION_INTEGRATION_TOKEN and share the CV database with the Notion integration.",
      503,
    );
  }

  async function api<T>(path: string, body?: Record<string, unknown>): Promise<T> {
    const res = await fetch(`https://api.notion.com/v1/${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        "Notion-Version": NOTION_VERSION,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      let message = `Notion could not load the CV (${res.status}). Try again.`;
      if (res.status === 404 || res.status === 400) {
        message =
          "Notion could not open that database or page. Share it with the Notion integration (••• → Connections), then try again.";
      } else if (res.status === 401 || res.status === 403) {
        message = "Notion rejected access. Check the Notion integration token and share the CV database with it.";
      } else if (res.status === 429) {
        message = "Notion is receiving too many requests. Wait a moment and try again.";
      }
      throw new NotionApiError(message, res.status);
    }
    return (await res.json()) as T;
  }

  async function list<T>(path: string, query = false): Promise<T[]> {
    const out: T[] = [];
    let cursor: string | null = null;
    do {
      let data: ListResponse<T>;
      if (query) {
        data = await api<ListResponse<T>>(path, {
          page_size: 100,
          ...(cursor ? { start_cursor: cursor } : {}),
        });
      } else {
        const qs = new URLSearchParams({ page_size: "100" });
        if (cursor) qs.set("start_cursor", cursor);
        data = await api<ListResponse<T>>(`${path}?${qs}`);
      }
      out.push(...(data.results || []));
      cursor = data.has_more ? data.next_cursor || null : null;
    } while (cursor);
    return out;
  }

  const children = (blockId: string) => list<NotionBlock>(`blocks/${blockId}/children`);

  async function readPage(page: NotionPage): Promise<{ text: string; blocks: NotionBlock[] }> {
    if (page.archived || page.in_trash) {
      throw new NotionCvError("That Notion CV is in the trash or archived.");
    }
    const blocks = await children(page.id);
    const files: Array<{ file: NotionFile; pdf: boolean }> = [];
    const lines: string[] = [];

    async function walk(items: NotionBlock[], depth: number, topLevel = false, listDepth = 0) {
      if (depth > 12) throw new NotionCvError("That Notion page has too many nested sections.");
      let skippingAssessment = false;
      let numbered = 0;
      for (const block of items) {
        if (block.archived || block.in_trash) continue;
        const data = payload(block);
        if (topLevel && block.type === "heading_1") {
          skippingAssessment = /^AI assessment(?: \(tailored\))?$/i.test(plain(data.rich_text).trim());
        }
        if (skippingAssessment) continue;
        if (block.type === "child_page" || block.type === "child_database") continue;

        if (block.type === "file" || block.type === "pdf") {
          files.push({ file: data, pdf: block.type === "pdf" });
        }

        const isList = ["bulleted_list_item", "numbered_list_item", "to_do"].includes(block.type);
        numbered = block.type === "numbered_list_item" ? numbered + 1 : 0;
        let line = markdown(data.rich_text);
        if (block.type === "divider") line = "---";
        if (block.type === "table_row") {
          line = `| ${(data.cells || []).map((cell) => markdown(cell).replace(/\n/g, " ")).join(" | ")} |`;
        }
        if (line) {
          const heading = block.type.match(/^heading_([1-4])$/);
          if (heading) {
            line = `${"#".repeat(Number(heading[1]))} ${line}`;
          } else if (isList) {
            const marker =
              block.type === "numbered_list_item"
                ? `${numbered}. `
                : block.type === "to_do"
                  ? `- [${data.checked ? "x" : " "}] `
                  : "- ";
            const indent = "  ".repeat(listDepth);
            line = line
              .split("\n")
              .filter((part) => part.trim())
              .map((part, index) => `${indent}${index === 0 ? marker : "  "}${part.trim()}`)
              .join("\n");
          } else if (block.type === "quote") {
            line = line.split("\n").map((part) => `> ${part}`).join("\n");
          } else if (block.type === "code") {
            line = `\`\`\`\n${plain(data.rich_text)}\n\`\`\``;
          } else if (listDepth > 0) {
            const indent = "  ".repeat(listDepth);
            line = line.split("\n").map((part) => `${indent}${part}`).join("\n");
          }
          lines.push(line);
        }
        if (block.type === "synced_block" && data.synced_from?.block_id) {
          await walk(await children(data.synced_from.block_id), depth + 1, false, listDepth);
        } else if (block.has_children) {
          await walk(
            await children(block.id),
            depth + 1,
            false,
            isList ? listDepth + 1 : listDepth,
          );
        }
      }
    }

    await walk(blocks, 0, true);

    for (const [name, prop] of Object.entries(page.properties || {})) {
      if (prop.type !== "files") continue;
      // Avoid unrelated attachments such as cover letters or job descriptions.
      if (/cover letter|job description|\bjd\b|assessment/i.test(name)) continue;
      for (const file of prop.files || []) files.push({ file, pdf: false });
    }

    // The page's own text is the source of truth. Attachments are only a fallback.
    let text = lines.join("\n\n").trim();
    if (!text.replace(/^---$/gm, "").trim()) {
      text = "";
      for (const [name, prop] of Object.entries(page.properties || {})) {
        if (prop.type === "rich_text" && isCvTitle(name)) {
          text = markdown(prop.rich_text);
          if (text) break;
        }
      }
    }
    if (text) return { text, blocks };

    for (const { file, pdf } of files) {
      try {
        const attached = await extractAttachment(file, pdf);
        if (attached) return { text: attached, blocks };
      } catch {
        // Try the next attachment.
      }
    }
    return { text: "", blocks };
  }

  async function readDatabase(databaseId: string): Promise<NotionCvResult> {
    const pages = (await list<NotionPage>(`databases/${databaseId}/query`, true)).filter(
      (page) => !page.archived && !page.in_trash,
    );
    if (!pages.length) throw new NotionCvError("That Notion database has no entries.");

    if (selectedPageId) {
      const selected = pages.find((page) => normalizeId(page.id) === normalizeId(selectedPageId));
      if (!selected) throw new NotionCvError("That CV is no longer in the Notion database.", 404);
      return finishPage(selected);
    }

    // Artefacts databases also contain cover letters and job descriptions.
    // Shared CV databases, such as Designer CVs, name each row after a person.
    const namedCvs = pages.filter((page) => isCvTitle(pageTitle(page)));
    const sourceCvs = namedCvs.filter((page) => !isTailoredTitle(pageTitle(page)));
    const candidates = sourceCvs.length ? sourceCvs : namedCvs.length ? namedCvs : pages;

    if (candidates.length === 1) return finishPage(candidates[0]);

    // Several clients or versions may share a database. Let the user choose.
    return {
      choices: candidates.map((page) => ({ id: page.id, title: pageTitle(page) })),
    };
  }

  async function finishPage(page: NotionPage): Promise<NotionCvResult> {
    const { text } = await readPage(page);
    if (!text) {
      throw new NotionCvError(
        "No CV text was found in that Notion page. Add the CV to the page or attach a PDF, text, or Markdown file.",
      );
    }
    return { text, title: pageTitle(page) };
  }

  let isDatabase = false;
  try {
    await api(`databases/${id}`);
    isDatabase = true;
  } catch (error) {
    if (!(error instanceof NotionApiError) || (error.notionStatus !== 400 && error.notionStatus !== 404)) {
      throw error;
    }
  }
  if (isDatabase) return readDatabase(id);

  const page = await api<NotionPage>(`pages/${id}`);
  const { text, blocks } = await readPage(page);
  if (text && !selectedPageId) return { text, title: pageTitle(page) };

  // Coaching plans and CV folders can contain the database as a child.
  const databases: NotionBlock[] = blocks.filter((block) => block.type === "child_database");
  if (!databases.length) {
    for (const block of blocks) {
      if (
        block.type === "child_page" &&
        /artefact|artifact|\bcvs?\b|resume/i.test(payload(block).title || "")
      ) {
        databases.push(...(await children(block.id)).filter((child) => child.type === "child_database"));
      }
    }
  }
  const preferred = databases.filter((block) =>
    /artefact|artifact|\bcvs?\b|resume/i.test(payload(block).title || ""),
  );
  const choices = preferred.length ? preferred : databases;
  if (choices.length === 1) return readDatabase(choices[0].id);
  if (choices.length > 1) {
    throw new NotionCvError(
      "That Notion page contains several databases. Paste the URL of the database that holds the CV.",
    );
  }
  throw new NotionCvError(
    "No CV text was found at that Notion URL. Add the CV to the page or attach a PDF, text, or Markdown file.",
  );
}
