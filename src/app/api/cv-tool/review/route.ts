import { NextResponse } from "next/server";
import { requireCvAdmin } from "@/lib/cv-tool/auth";
import { reviewBaseline, reviewTailored } from "@/lib/cv-tool/review";
import type { ConfirmedReview } from "@/lib/cv-tool/types";

export async function POST(request: Request) {
  try {
    await requireCvAdmin();
  } catch {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const body = (await request.json()) as {
    version?: "baseline" | "tailored";
    markdown?: string;
    baseline?: string;
    jd?: string;
    sourceCv?: string;
    keywords?: string[];
    confirmed?: ConfirmedReview[];
  };
  const markdown = typeof body.markdown === "string" ? body.markdown : "";
  if (!markdown.trim()) {
    return NextResponse.json({ error: "The CV is empty." }, { status: 400 });
  }
  const confirmed = Array.isArray(body.confirmed) ? body.confirmed : [];
  if (body.version === "tailored") {
    return NextResponse.json(
      reviewTailored({
        markdown,
        baseline: body.baseline || "",
        jd: body.jd || "",
        sourceCv: body.sourceCv || "",
        keywords: Array.isArray(body.keywords)
          ? body.keywords.filter((keyword): keyword is string => typeof keyword === "string")
          : [],
        confirmed,
      }),
    );
  }
  return NextResponse.json(reviewBaseline(markdown, confirmed));
}
