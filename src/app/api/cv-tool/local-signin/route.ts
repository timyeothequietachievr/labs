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

export async function GET(request: Request) {
  const session = await getCvSession();
  if (session) {
    return redirectOnSameHost(request, "/cv-tool");
  }

  const host = request.headers.get("host");
  const email = localTestAdminEmail(host);
  if (!email) {
    return redirectOnSameHost(request, "/cv-tool/login");
  }

  const token = await createCvSessionToken(email);
  await setCvSessionCookie(token);
  return redirectOnSameHost(request, "/cv-tool");
}
