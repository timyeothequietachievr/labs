import { NextResponse } from "next/server";
import { requireCvAdmin } from "@/lib/cv-tool/auth";
import { loadSampleJdFixture, loadTimCvFixture } from "@/lib/cv-tool/fixtures";

export async function GET(request: Request) {
  try {
    await requireCvAdmin();
  } catch {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const kind = new URL(request.url).searchParams.get("kind");
  if (kind === "cv") {
    const text = await loadTimCvFixture();
    if (!text) {
      return NextResponse.json(
        {
          error:
            "Tim CV fixture is not readable on this server. Paste or upload the CV instead.",
        },
        { status: 404 },
      );
    }
    return NextResponse.json({ text, label: "Tim CV fixture" });
  }

  if (kind === "jd") {
    const text = await loadSampleJdFixture();
    if (!text) {
      return NextResponse.json(
        { error: "Sample job description is not readable on this server." },
        { status: 404 },
      );
    }
    return NextResponse.json({
      text,
      label: "Lightspeed Senior Manager, Product Design",
      url: "https://jobs.ashbyhq.com/lightspeedhq/878dbbdc-8977-4f8a-8040-431da25eb956",
    });
  }

  return NextResponse.json({ error: "Unknown fixture." }, { status: 400 });
}
