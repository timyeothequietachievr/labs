import { NextResponse } from "next/server";
import { requireCvAdmin } from "@/lib/cv-tool/auth";
import { loadSampleJdFixture } from "@/lib/cv-tool/fixtures";
import { fetchCvJobDescription } from "@/lib/cv-tool/fetch-jd";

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
