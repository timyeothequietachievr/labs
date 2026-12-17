import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { BobbieTribute } from "@/components/bobbie/BobbieTribute";
import {
  isBobbieAdminAllowed,
  isLoopbackHost,
} from "@/lib/bobbie/localhost-only";

/**
 * Localhost-only Bobbie admin (delete comments).
 * Hard-blocked on Vercel; 404 outside loopback.
 */
export default async function BobbieAdminPage() {
  // Construct a Request-like check via env + Host.
  if (process.env.VERCEL === "1") {
    notFound();
  }

  const headerStore = await headers();
  const host =
    headerStore.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    headerStore.get("host") ||
    "";
  const hostname = host.split(":")[0] ?? "";

  if (!isLoopbackHost(hostname) && !isBobbieAdminAllowed()) {
    notFound();
  }

  return <BobbieTribute adminMode />;
}
