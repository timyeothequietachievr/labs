/**
 * Admin delete tooling must never run on production hosts.
 * Hard-block on Vercel; otherwise allow loopback only.
 */
export function isBobbieAdminAllowed(request?: Request): boolean {
  // Deployed Vercel (bobbie-tribute / Labs) must never expose admin delete.
  if (process.env.VERCEL === "1") return false;

  if (!request) {
    return process.env.NODE_ENV !== "production";
  }

  try {
    const url = new URL(request.url);
    if (isLoopbackHost(url.hostname)) return true;
  } catch {
    /* ignore */
  }

  const host =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host") ||
    "";
  const hostname = host.split(":")[0]?.toLowerCase() ?? "";
  return isLoopbackHost(hostname);
}

/** @deprecated use isBobbieAdminAllowed */
export function isLocalhostRequest(request: Request): boolean {
  return isBobbieAdminAllowed(request);
}

export function isLoopbackHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "[::1]" ||
    host === "::1"
  );
}
