import { NextResponse } from "next/server";
import {
  bobbieCommentsConfigured,
  createBobbieComment,
  listBobbieComments,
} from "@/lib/bobbie/comments";
import {
  checkRateLimit,
  clientIp,
  honeypotTripped,
} from "@/lib/bobbie/comment-guard";

export async function GET() {
  if (!bobbieCommentsConfigured()) {
    return NextResponse.json(
      {
        error:
          "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local",
      },
      { status: 503 },
    );
  }

  try {
    const comments = await listBobbieComments();
    return NextResponse.json({ comments });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to list comments";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!bobbieCommentsConfigured()) {
    return NextResponse.json(
      {
        error:
          "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local",
      },
      { status: 503 },
    );
  }

  try {
    const body = await request.json();

    // Honeypot: real users never fill this; bots often do.
    if (honeypotTripped(body.website ?? body.company ?? body.url)) {
      return NextResponse.json({ ok: true }, { status: 201 });
    }

    const limited = checkRateLimit(clientIp(request));
    if (limited) {
      return NextResponse.json({ error: limited }, { status: 429 });
    }

    const name = String(body.name ?? "").trim();
    const message = String(body.message ?? body.body ?? "").trim();
    if (!name || !message) {
      return NextResponse.json(
        { error: "Name and message are required" },
        { status: 400 },
      );
    }

    const comment = await createBobbieComment({ name, message });
    return NextResponse.json({ comment }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to save comment";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
