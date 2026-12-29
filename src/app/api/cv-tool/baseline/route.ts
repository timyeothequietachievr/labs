import { NextResponse } from "next/server";
import { requireCvAdmin } from "@/lib/cv-tool/auth";
import { buildBaseline } from "@/lib/cv-tool/baseline";

export async function POST(request: Request) {
  try {
    await requireCvAdmin();
  } catch {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const body = (await request.json()) as { cv?: string };
  const result = buildBaseline(body.cv || "");
  return NextResponse.json(result);
}
