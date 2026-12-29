import { NextResponse } from "next/server";
import { requireCvAdmin } from "@/lib/cv-tool/auth";
import {
  listKeywordLibrary,
  loadRoleKeywords,
  saveKeywordLibraryEntry,
  keywordStoreKind,
} from "@/lib/cv-tool/keyword-store";
import {
  extractJobKeywords,
  keywordKey,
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

function withoutDismissed(keywords: CvKeyword[], dismissed: string[]) {
  const blocked = new Set(dismissed.map(keywordKey));
  return keywords.filter((keyword) => !blocked.has(keywordKey(keyword.text)));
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
      urls: job.urls || [],
      employer: job.employer || "",
      title: job.title || "",
      requisitionId: job.requisitionId || "",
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
    keywords?: CvKeyword[];
    dismissed?: string[];
    save?: boolean;
    replace?: boolean;
  };
  const jd = body.jd || "";
  const url = body.url || "";
  const jobs = await listKeywordLibrary();

  if (body.replace && Array.isArray(body.keywords)) {
    const dismissed = Array.isArray(body.dismissed) ? body.dismissed : [];
    const keywords = withoutDismissed(body.keywords, dismissed);
    if (body.save !== false && jd.trim()) {
      const saved = await saveKeywordLibraryEntry({ url, jd, keywords, dismissed });
      if (saved.match === "ambiguous") {
        return NextResponse.json({
          store: keywordStoreKind(),
          keywords,
          dismissed,
          ambiguous: true,
          message: "More than one saved role matches this job. Keywords were not saved.",
        });
      }
    }
    return NextResponse.json({
      store: keywordStoreKind(),
      keywords,
      dismissed,
      ambiguous: false,
    });
  }

  const loaded = jd.trim() ? await loadRoleKeywords({ url, jd }) : { match: "none" as const, job: null };
  if (loaded.match === "ambiguous") {
    const keywords = withoutDismissed(
      extractJobKeywords(jd, libraryPhrases(jobs), body.highlights || []),
      body.dismissed || [],
    );
    return NextResponse.json({
      store: keywordStoreKind(),
      keywords,
      dismissed: body.dismissed || [],
      ambiguous: true,
      message: "More than one saved role matches this job. Saved keywords were not reused.",
    });
  }

  if (loaded.job) {
    return NextResponse.json({
      store: keywordStoreKind(),
      keywords: loaded.job.keywords,
      dismissed: loaded.job.dismissed || [],
      ambiguous: false,
    });
  }

  const dismissed = Array.isArray(body.dismissed) ? body.dismissed : [];
  const keywords = withoutDismissed(
    extractJobKeywords(jd, libraryPhrases(jobs), body.highlights || []),
    dismissed,
  );
  if (body.save !== false && jd.trim()) {
    const saved = await saveKeywordLibraryEntry({ url, jd, keywords, dismissed });
    if (saved.match === "ambiguous") {
      return NextResponse.json({
        store: keywordStoreKind(),
        keywords,
        dismissed,
        ambiguous: true,
        message: "More than one saved role matches this job. Keywords were not saved.",
      });
    }
  }
  return NextResponse.json({
    store: keywordStoreKind(),
    keywords,
    dismissed,
    ambiguous: false,
  });
}
