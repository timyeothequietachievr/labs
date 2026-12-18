import { NextResponse } from "next/server";
import {
  bobbieCommentsConfigured,
  deleteBobbieComment,
} from "@/lib/bobbie/comments";
import { isBobbieAdminAllowed } from "@/lib/bobbie/localhost-only";

export async function DELETE(request: Request) {
  if (!isBobbieAdminAllowed(request)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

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
    const body = await request.json().catch(() => ({}));
    const id = String(
      (body as { id?: string }).id ??
        new URL(request.url).searchParams.get("id") ??
        "",
    ).trim();
    if (!id) {
      return NextResponse.json({ error: "Comment id is required" }, { status: 400 });
    }

    await deleteBobbieComment(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete comment";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
