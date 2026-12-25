import { NextResponse } from "next/server";
import { requireCvAdmin } from "@/lib/cv-tool/auth";
import {
  listKeywordLibrary,
  saveKeywordLibraryEntry,
  keywordStoreKind,
} from "@/lib/cv-tool/keyword-store";
import {
  extractJobKeywords,
  libraryPhrases,
  type CvKeyword,
} from "@/lib/cv-tool/keywords";

async function guard() {
  try {
    await requireCvAdmin();
    return null;
  } catch {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
}

export async function GET() {
  const denied = await guard();
  if (denied) return denied;
  const jobs = await listKeywordLibrary();
  return NextResponse.json({
    store: keywordStoreKind(),
    jobs: jobs.map((job) => ({
      id: job.id,
      url: job.url,
      keywords: job.keywords,
      updatedAt: job.updatedAt,
    })),
  });
}

export async function POST(request: Request) {
  const denied = await guard();
  if (denied) return denied;
  const body = (await request.json()) as {
    url?: string;
    jd?: string;
    highlights?: CvKeyword[];
    save?: boolean;
  };
  const jd = body.jd || "";
  const url = body.url || "";
  const jobs = await listKeywordLibrary();
  const keywords = extractJobKeywords(jd, libraryPhrases(jobs), body.highlights || []);
  if (body.save !== false && jd.trim()) {
    await saveKeywordLibraryEntry({ url, jd, keywords });
  }
  return NextResponse.json({
    store: keywordStoreKind(),
    keywords,
  });
}
