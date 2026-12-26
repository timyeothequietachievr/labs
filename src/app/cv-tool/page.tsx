import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { CvToolApp } from "@/components/cv-tool/CvToolApp";
import { getCvSession, localTestAdminEmail } from "@/lib/cv-tool/auth";
import { notionExportStatus } from "@/lib/cv-tool/notion-export";

export default async function CvToolPage() {
  const session = await getCvSession();
  if (!session) {
    const host = (await headers()).get("host");
    if (localTestAdminEmail(host)) redirect("/api/cv-tool/local-signin");
    redirect("/cv-tool/login");
  }
  return <CvToolApp email={session.email} notionStatus={notionExportStatus()} />;
}
