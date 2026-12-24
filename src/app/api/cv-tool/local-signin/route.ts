import { NextResponse } from "next/server";
import {
  createCvSessionToken,
  getCvSession,
  localTestAdminEmail,
  setCvSessionCookie,
} from "@/lib/cv-tool/auth";

export async function GET(request: Request) {
  const session = await getCvSession();
  if (session) {
    return NextResponse.redirect(new URL("/cv-tool", request.url));
  }

  const host = request.headers.get("host");
  const email = localTestAdminEmail(host);
  if (!email) {
    return NextResponse.redirect(new URL("/cv-tool/login", request.url));
  }

  const token = await createCvSessionToken(email);
  await setCvSessionCookie(token);
  return NextResponse.redirect(new URL("/cv-tool", request.url));
}
