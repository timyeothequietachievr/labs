import { NextResponse } from "next/server";
import { requireCvAdmin } from "@/lib/cv-tool/auth";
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
  };
  const result = tailorBaseline(body.baseline || "", body.jd || "", body.sourceCv || "");
  return NextResponse.json(result);
}
