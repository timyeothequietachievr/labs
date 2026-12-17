/**
 * Light anti-bot helpers for Bobbie comments.
 * Honeypot + in-memory IP rate limit (best-effort on serverless).
 * Cloudflare Turnstile can layer on later without changing the form shape much.
 */

const WINDOW_MS = 10 * 60 * 1000;
const MAX_POSTS = 5;

type Bucket = { timestamps: number[] };

const buckets = new Map<string, Bucket>();

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real;
  return "unknown";
}

export function honeypotTripped(value: unknown): boolean {
  if (value == null) return false;
  return String(value).trim().length > 0;
}

/** Returns null if allowed, or an error message if limited. */
export function checkRateLimit(ip: string, now = Date.now()): string | null {
  const key = ip || "unknown";
  let bucket = buckets.get(key);
  if (!bucket) {
    bucket = { timestamps: [] };
    buckets.set(key, bucket);
  }

  bucket.timestamps = bucket.timestamps.filter((t) => now - t < WINDOW_MS);
  if (bucket.timestamps.length >= MAX_POSTS) {
    return "Too many comments — please try again in a few minutes.";
  }
  bucket.timestamps.push(now);
  return null;
}
