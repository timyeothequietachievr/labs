import { NextResponse } from "next/server";
import { requireCvAdmin } from "@/lib/cv-tool/auth";
import { boldKeywordsInMarkdown } from "@/lib/cv-tool/keywords";
import { tailorBaseline } from "@/lib/cv-tool/tailor";

export async function POST(request: Request) {
  try {
    await requireCvAdmin();
  } catch {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const body = (await request.json()) as {
    baseline?: string;
    jd?: string;
    sourceCv?: string;
    keywords?: string[];
  };
  const result = tailorBaseline(body.baseline || "", body.jd || "", body.sourceCv || "");
  const keywords = Array.isArray(body.keywords) ? body.keywords : [];
  if (result.markdown && keywords.length) {
    result.markdown = boldKeywordsInMarkdown(result.markdown, keywords);
  }
  return NextResponse.json(result);
}
