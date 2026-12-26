import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { getSession } from "@/lib/job-search/auth";

const COOKIE = "qa_cv_tool_session";
const MAX_AGE = 60 * 60 * 24 * 14;

function secretKey() {
  const secret =
    process.env.CV_TOOL_AUTH_SECRET ||
    process.env.JOB_SEARCH_AUTH_SECRET ||
    process.env.JOB_SEARCH_COACH_PASSWORD ||
    "dev-only-change-me";
  return new TextEncoder().encode(secret);
}

const TIM_LOGIN = "tim@thequietachievr.com";

export function getCvAdminCredentials() {
  const email = process.env.CV_TOOL_ADMIN_EMAIL;
  const password = process.env.CV_TOOL_ADMIN_PASSWORD;
  if (!email || !password) return null;
  return { email, password };
}

function isLocalHost(host: string | null) {
  if (!host) return false;
  const hostname = host.split(":")[0]?.replace(/^\[|\]$/g, "").toLowerCase();
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
}

export function localTestAdminEmail(host: string | null) {
  if (process.env.NODE_ENV !== "development") return null;
  if (!isLocalHost(host)) return null;
  const creds = getCvAdminCredentials();
  if (!creds) return null;
  const email = creds.email.trim().toLowerCase();
  if (!email || email === TIM_LOGIN) return null;
  return email;
}

export function verifyCvAdmin(email: string, password: string) {
  const creds = getCvAdminCredentials();
  if (!creds) return false;
  return (
    email.trim().toLowerCase() === creds.email.trim().toLowerCase() &&
    password === creds.password
  );
}

export async function createCvSessionToken(email: string) {
  return new SignJWT({ email, role: "cv-admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secretKey());
}

async function verifyCvSessionToken(token: string) {
  try {
    const { payload } = await jwtVerify(token, secretKey());
    if (payload.role !== "cv-admin" || typeof payload.email !== "string") {
      return null;
    }
    return { email: payload.email };
  } catch {
    return null;
  }
}

export async function setCvSessionCookie(token: string) {
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function clearCvSessionCookie() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

export async function getCvSession() {
  const coach = await getSession();
  if (coach) return coach;
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  return verifyCvSessionToken(token);
}

export async function requireCvAdmin() {
  const session = await getCvSession();
  if (!session) throw new Error("UNAUTHORIZED");
  return session;
}
