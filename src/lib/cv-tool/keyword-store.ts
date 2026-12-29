import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { CvKeyword, KeywordLibraryEntry } from "@/lib/cv-tool/keywords";
import {
  isNotionRoleUrl,
  normalizeRoleUrl,
  roleIdentityFromJd,
  sameEmployer,
  sameText,
} from "@/lib/cv-tool/role-identity";

const DATA_PATH = path.join(process.cwd(), ".data", "cv-tool-keywords.json");

type KeywordStore = {
  jobs: KeywordLibraryEntry[];
};

export type RoleMatch =
  | { status: "matched"; job: KeywordLibraryEntry }
  | { status: "none" }
  | { status: "ambiguous" };

function emptyStore(): KeywordStore {
  return { jobs: [] };
}

export function keywordStoreKind() {
  return "local-file" as const;
}

function hydrate(entry: KeywordLibraryEntry): KeywordLibraryEntry {
  const identity = roleIdentityFromJd(entry.jd || "");
  const urls = Array.isArray(entry.urls) ? entry.urls : [];
  const url = entry.url?.trim() || "";
  return {
    ...entry,
    url,
    urls: [...new Set([url, ...urls].map(normalizeRoleUrl).filter(Boolean))],
    requisitionId: entry.requisitionId || identity.requisitionId,
    employer: entry.employer || identity.employer,
    title: entry.title || identity.title,
    dismissed: Array.isArray(entry.dismissed) ? entry.dismissed : [],
    keywords: Array.isArray(entry.keywords) ? entry.keywords : [],
  };
}

async function readStore(): Promise<KeywordStore> {
  try {
    const raw = await fs.readFile(DATA_PATH, "utf8");
    const parsed = JSON.parse(raw) as KeywordStore;
    return { jobs: Array.isArray(parsed.jobs) ? parsed.jobs.map(hydrate) : [] };
  } catch {
    return emptyStore();
  }
}

async function writeStore(store: KeywordStore) {
  await fs.mkdir(path.dirname(DATA_PATH), { recursive: true });
  await fs.writeFile(DATA_PATH, JSON.stringify(store, null, 2), "utf8");
}

export function jobLibraryId(url: string, jd: string) {
  return createHash("sha256").update(`${url.trim()}\n${jd.trim()}`).digest("hex").slice(0, 16);
}

function roleId(identity: { requisitionId: string; employer: string; title: string }, url: string, jd: string) {
  const basis = identity.requisitionId
    ? `req:${identity.requisitionId.toLowerCase()}`
    : identity.employer && identity.title
      ? `role:${identity.employer.toLowerCase()}|${identity.title.toLowerCase()}`
      : `${normalizeRoleUrl(url)}\n${jd.trim()}`;
  return createHash("sha256").update(basis).digest("hex").slice(0, 16);
}

function roleCompatible(
  job: KeywordLibraryEntry,
  identity: { requisitionId: string; employer: string; title: string },
) {
  if (identity.requisitionId && job.requisitionId && !sameText(job.requisitionId, identity.requisitionId)) {
    return false;
  }
  if (identity.employer && job.employer && !sameEmployer(job.employer, identity.employer)) return false;
  if (identity.title && job.title && !sameText(job.title, identity.title)) return false;
  return true;
}

function uniqueJobs(jobs: KeywordLibraryEntry[]) {
  const seen = new Set<string>();
  return jobs.filter((job) => {
    if (seen.has(job.id)) return false;
    seen.add(job.id);
    return true;
  });
}

function contentWords(jd: string) {
  return new Set((jd || "").toLowerCase().match(/\p{L}{4,}/gu) || []);
}

/**
 * The Job URL field can hold a new link before it is fetched, so an older job
 * description may have been saved under this page. Accept the page match unless
 * both the title and most of the wording differ.
 */
function notionPageCompatible(job: KeywordLibraryEntry, title: string, jd: string) {
  if (!title || !job.title || sameText(job.title, title)) return true;
  const saved = contentWords(job.jd);
  const current = contentWords(jd);
  const smaller = Math.min(saved.size, current.size);
  if (!smaller) return false;
  let shared = 0;
  for (const word of current) if (saved.has(word)) shared += 1;
  return shared / smaller >= 0.7;
}

export function matchRole(
  jobs: KeywordLibraryEntry[],
  input: { url: string; jd: string },
): RoleMatch {
  const identity = roleIdentityFromJd(input.jd);
  const url = normalizeRoleUrl(input.url);
  let hydrated = jobs.map(hydrate);

  if (isNotionRoleUrl(url)) {
    const pageHits = uniqueJobs(
      hydrated.filter((job) => (job.urls || []).includes(url) && notionPageCompatible(job, identity.title, input.jd)),
    );
    if (pageHits.length > 1) return { status: "ambiguous" };
    if (pageHits.length === 1) return { status: "matched", job: pageHits[0] };
    // Roles saved for other Notion pages keep their own keywords.
    hydrated = hydrated.filter((job) => !(job.urls || []).some(isNotionRoleUrl));
  }

  const reqHits = identity.requisitionId
    ? hydrated.filter((job) => sameText(job.requisitionId || "", identity.requisitionId))
    : [];
  const roleHits =
    !identity.requisitionId && identity.employer && identity.title
      ? hydrated.filter(
          (job) => sameEmployer(job.employer || "", identity.employer) && sameText(job.title || "", identity.title),
        )
      : [];
  const urlHits = url
    ? hydrated.filter((job) => (job.urls || []).includes(url) && roleCompatible(job, identity))
    : [];

  if (identity.requisitionId && reqHits.length > 1) return { status: "ambiguous" };
  if (!identity.requisitionId && roleHits.length > 1) return { status: "ambiguous" };
  if (urlHits.length > 1) return { status: "ambiguous" };

  const chosen = uniqueJobs([
    ...(identity.requisitionId ? reqHits : roleHits),
    ...urlHits,
  ]);
  if (chosen.length > 1) return { status: "ambiguous" };
  if (chosen.length === 1) return { status: "matched", job: chosen[0] };
  return { status: "none" };
}

export async function listKeywordLibrary() {
  const store = await readStore();
  return store.jobs;
}

export async function loadRoleKeywords(input: { url: string; jd: string }) {
  const store = await readStore();
  const match = matchRole(store.jobs, input);
  if (match.status === "ambiguous") {
    return { match: match.status, job: null as KeywordLibraryEntry | null };
  }
  if (match.status === "matched") {
    const url = normalizeRoleUrl(input.url);
    if (url && !(match.job.urls || []).includes(url)) {
      match.job.urls = [...(match.job.urls || []), url];
      match.job.url = match.job.url || input.url.trim();
      match.job.updatedAt = new Date().toISOString();
      const index = store.jobs.findIndex((job) => job.id === match.job.id);
      if (index >= 0) store.jobs[index] = match.job;
      await writeStore(store);
    }
    return { match: match.status, job: match.job };
  }
  return { match: match.status, job: null as KeywordLibraryEntry | null };
}

export async function saveKeywordLibraryEntry(input: {
  url: string;
  jd: string;
  keywords: CvKeyword[];
  dismissed?: string[];
}) {
  const store = await readStore();
  const match = matchRole(store.jobs, input);
  if (match.status === "ambiguous") {
    return { match: match.status, entry: null as KeywordLibraryEntry | null };
  }

  const identity = roleIdentityFromJd(input.jd);
  const url = normalizeRoleUrl(input.url);
  const existing = match.status === "matched" ? match.job : null;
  let id = existing?.id || roleId(identity, input.url, input.jd);
  if (!existing && isNotionRoleUrl(url) && store.jobs.some((job) => job.id === id)) {
    id = createHash("sha256").update(`${url}\n${identity.title.toLowerCase()}`).digest("hex").slice(0, 16);
  }
  const entry: KeywordLibraryEntry = {
    id,
    url: existing?.url || input.url.trim(),
    urls: [...new Set([...(existing?.urls || []), url].filter(Boolean))],
    requisitionId: identity.requisitionId || existing?.requisitionId || "",
    employer: identity.employer || existing?.employer || "",
    title: identity.title || existing?.title || "",
    jd: input.jd,
    keywords: input.keywords,
    dismissed: input.dismissed ?? existing?.dismissed ?? [],
    updatedAt: new Date().toISOString(),
  };
  const index = store.jobs.findIndex((job) => job.id === entry.id);
  if (index >= 0) store.jobs[index] = entry;
  else store.jobs.unshift(entry);
  await writeStore(store);
  return { match: match.status, entry };
}
