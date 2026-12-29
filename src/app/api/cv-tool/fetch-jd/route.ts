import { NextResponse } from "next/server";
import { requireCvAdmin } from "@/lib/cv-tool/auth";
import { loadSampleJdFixture } from "@/lib/cv-tool/fixtures";
import { fetchCvJobDescription } from "@/lib/cv-tool/fetch-jd";
import { loadJobDescriptionFromNotion, NotionCvError } from "@/lib/cv-tool/notion-import";
import { notionPageIdFromUrl } from "@/lib/cv-tool/notion-url";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    await requireCvAdmin();
  } catch {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const body = (await request.json()) as { url?: string };
  const url = body.url?.trim() || "";
  if (!url) {
    return NextResponse.json({ error: "Paste a job URL first." }, { status: 400 });
  }

  const notionId = notionPageIdFromUrl(url);
  if (notionId) {
    try {
      const text = await loadJobDescriptionFromNotion(notionId);
      return NextResponse.json(
        { text, source: "notion" },
        { headers: { "Cache-Control": "no-store" } },
      );
    } catch (error) {
      if (error instanceof NotionCvError) {
        return NextResponse.json({ error: error.message }, { status: error.status });
      }
      return NextResponse.json(
        { error: "Could not load the job description from Notion. Try again." },
        { status: 502 },
      );
    }
  }

  const fetched = await fetchCvJobDescription(url);
  if (fetched) {
    return NextResponse.json({ text: fetched, source: "url" });
  }

  const sample = await loadSampleJdFixture();
  if (
    sample &&
    url.includes("lightspeedhq/878dbbdc-8977-4f8a-8040-431da25eb956")
  ) {
    return NextResponse.json({
      text: sample,
      source: "sample",
      message: "URL fetch failed, so the sample Lightspeed job description was loaded.",
    });
  }

  return NextResponse.json(
    {
      error:
        "Could not fetch that job URL. Paste the job description, or load the sample JD.",
    },
    { status: 502 },
  );
}
