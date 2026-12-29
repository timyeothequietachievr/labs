import { NextResponse } from "next/server";
import { clearCvSessionCookie } from "@/lib/cv-tool/auth";
import { clearSessionCookie } from "@/lib/job-search/auth";

export async function POST(request: Request) {
  await clearCvSessionCookie();
  await clearSessionCookie();
  return NextResponse.redirect(new URL("/cv-tool/login", request.url), {
    status: 303,
  });
}
