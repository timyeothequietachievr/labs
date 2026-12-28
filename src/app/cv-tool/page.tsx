import { readFile } from "node:fs/promises";
import path from "node:path";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { CvToolApp } from "@/components/cv-tool/CvToolApp";
import { getCvSession, localTestAdminEmail } from "@/lib/cv-tool/auth";
import { notionExportStatus } from "@/lib/cv-tool/notion-export";
import type { CvReimport } from "@/lib/cv-tool/memory";

async function localReimport(host: string | null): Promise<CvReimport | null> {
  if (!localTestAdminEmail(host)) return null;
  try {
    const raw = await readFile(path.join(process.cwd(), ".data", "cv-tool-reimport.json"), "utf8");
    const data = JSON.parse(raw) as Partial<CvReimport>;
    if (typeof data.id === "string" && data.id && typeof data.url === "string" && data.url) {
      return { id: data.id, url: data.url };
    }
  } catch {
    // A one-time reimport is optional and configured only on the local machine.
  }
  return null;
}

export default async function CvToolPage() {
  const session = await getCvSession();
  const host = (await headers()).get("host");
  if (!session) {
    if (localTestAdminEmail(host)) redirect("/api/cv-tool/local-signin");
    redirect("/cv-tool/login");
  }
  return (
    <CvToolApp
      email={session.email}
      notionStatus={notionExportStatus()}
      reimport={await localReimport(host)}
    />
  );
}
