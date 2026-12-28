import { NextResponse } from "next/server";
import { requireCvAdmin } from "@/lib/cv-tool/auth";
import { loadCvFromNotion, NotionCvError } from "@/lib/cv-tool/notion-import";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    await requireCvAdmin();
  } catch {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  let body: { url?: unknown; pageId?: unknown } | null;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Paste a Notion URL first." }, { status: 400 });
  }
  const url = typeof body?.url === "string" ? body.url.trim() : "";
  if (!url) {
    return NextResponse.json({ error: "Paste a Notion URL first." }, { status: 400 });
  }
  const pageId = typeof body?.pageId === "string" ? body.pageId : undefined;
  if (
    pageId !== undefined &&
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(pageId)
  ) {
    return NextResponse.json({ error: "Choose a valid Notion CV." }, { status: 400 });
  }

  try {
    const result = await loadCvFromNotion(url, pageId);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof NotionCvError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json(
      { error: "Could not load the CV from Notion. Try again." },
      { status: 502 },
    );
  }
}
