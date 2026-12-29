import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { localTestAdminEmail, requireCvAdmin } from "@/lib/cv-tool/auth";
import { isRolePreview } from "@/lib/cv-tool/role-preview";

export async function GET(request: Request) {
  try {
    await requireCvAdmin();
  } catch {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const host = request.headers.get("host");
  if (!localTestAdminEmail(host)) {
    return NextResponse.json({ error: "No role preview is configured." }, { status: 404 });
  }

  try {
    const raw = await readFile(path.join(process.cwd(), ".data", "cv-tool-role-preview.json"), "utf8");
    const preview = JSON.parse(raw) as unknown;
    if (!isRolePreview(preview)) {
      return NextResponse.json({ error: "The role preview file is not valid." }, { status: 500 });
    }
    return NextResponse.json(preview);
  } catch {
    return NextResponse.json({ error: "No role preview is configured." }, { status: 404 });
  }
}
