import { NextResponse } from "next/server";
import {
  createCvSessionToken,
  setCvSessionCookie,
  verifyCvAdmin,
} from "@/lib/cv-tool/auth";
import {
  createSessionToken,
  setSessionCookie,
  verifyPassword,
} from "@/lib/job-search/auth";

export async function POST(request: Request) {
  const form = await request.formData();
  const email = String(form.get("email") ?? "");
  const password = String(form.get("password") ?? "");

  if (verifyCvAdmin(email, password)) {
    const token = await createCvSessionToken(email.trim().toLowerCase());
    await setCvSessionCookie(token);
    return NextResponse.redirect(new URL("/cv-tool", request.url), { status: 303 });
  }

  if (verifyPassword(email, password)) {
    const token = await createSessionToken(email.trim().toLowerCase());
    await setSessionCookie(token);
    return NextResponse.redirect(new URL("/cv-tool", request.url), { status: 303 });
  }

  return NextResponse.redirect(new URL("/cv-tool/login?error=invalid", request.url), {
    status: 303,
  });
}
