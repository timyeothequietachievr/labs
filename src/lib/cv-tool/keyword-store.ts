import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { CvKeyword, KeywordLibraryEntry } from "@/lib/cv-tool/keywords";

const DATA_PATH = path.join(process.cwd(), ".data", "cv-tool-keywords.json");

type KeywordStore = {
  jobs: KeywordLibraryEntry[];
};

function emptyStore(): KeywordStore {
  return { jobs: [] };
}

export function keywordStoreKind() {
  return "local-file" as const;
}

async function readStore(): Promise<KeywordStore> {
  try {
    const raw = await fs.readFile(DATA_PATH, "utf8");
    const parsed = JSON.parse(raw) as KeywordStore;
    return { jobs: Array.isArray(parsed.jobs) ? parsed.jobs : [] };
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

export async function listKeywordLibrary() {
  const store = await readStore();
  return store.jobs;
}

export async function saveKeywordLibraryEntry(input: {
  url: string;
  jd: string;
  keywords: CvKeyword[];
}) {
  const store = await readStore();
  const id = jobLibraryId(input.url, input.jd);
  const entry: KeywordLibraryEntry = {
    id,
    url: input.url.trim(),
    jd: input.jd,
    keywords: input.keywords,
    updatedAt: new Date().toISOString(),
  };
  const index = store.jobs.findIndex((job) => job.id === id);
  if (index >= 0) store.jobs[index] = entry;
  else store.jobs.unshift(entry);
  await writeStore(store);
  return entry;
}
