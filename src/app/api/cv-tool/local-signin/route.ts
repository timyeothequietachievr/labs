import { NextResponse } from "next/server";
import {
  createCvSessionToken,
  getCvSession,
  localTestAdminEmail,
  setCvSessionCookie,
} from "@/lib/cv-tool/auth";

function redirectOnSameHost(request: Request, path: string) {
  const host = request.headers.get("host") || "localhost";
  const proto = request.headers.get("x-forwarded-proto") || "http";
  return NextResponse.redirect(new URL(path, `${proto}://${host}`));
}

function safeNext(request: Request) {
  const next = new URL(request.url).searchParams.get("next") || "/cv-tool";
  if (!next.startsWith("/cv-tool") || next.startsWith("//") || next.includes("://")) return "/cv-tool";
  return next;
}

export async function GET(request: Request) {
  const next = safeNext(request);
  const session = await getCvSession();
  if (session) {
    return redirectOnSameHost(request, next);
  }

  const host = request.headers.get("host");
  const email = localTestAdminEmail(host);
  if (!email) {
    return redirectOnSameHost(request, "/cv-tool/login");
  }

  const token = await createCvSessionToken(email);
  await setCvSessionCookie(token);
  return redirectOnSameHost(request, next);
}
