import { NextResponse } from "next/server";
import { requireCvAdmin } from "@/lib/cv-tool/auth";
import { createNotionCareerPage, notionExportStatus } from "@/lib/cv-tool/notion-export";
import { markdownToPdf } from "@/lib/cv-tool/pdf";

export const runtime = "nodejs";

export async function GET() {
  try {
    await requireCvAdmin();
  } catch {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  return NextResponse.json({
    notion: notionExportStatus(),
    pdf: {
      wired: true,
      message:
        "PDF export downloads an A4 CV in Atkinson Hyperlegible with the same bold text as on screen.",
    },
    markdown: { wired: true, message: "Markdown export downloads the current after CV." },
    googleDocs: {
      wired: false,
      message: "Google Docs export is skipped unless a logged-in Drive can create a new doc.",
    },
  });
}

export async function POST(request: Request) {
  try {
    await requireCvAdmin();
  } catch {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const body = (await request.json()) as {
    format?: string;
    markdown?: string;
    title?: string;
  };
  const markdown = body.markdown?.trim() || "";
  if (!markdown) {
    return NextResponse.json(
      { ok: false, message: "Run the baseline before exporting." },
      { status: 400 },
    );
  }

  if (body.format === "markdown") {
    return new NextResponse(markdown, {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": 'attachment; filename="cv-baseline.md"',
      },
    });
  }

  if (body.format === "pdf") {
    const pdf = await markdownToPdf(markdown);
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="cv-baseline.pdf"',
      },
    });
  }

  if (body.format === "notion") {
    const result = await createNotionCareerPage(
      body.title || "CV baseline",
      markdown,
    );
    return NextResponse.json(result, { status: result.ok ? 200 : 409 });
  }

  return NextResponse.json(
    { ok: false, message: "Unknown export format." },
    { status: 400 },
  );
}
