import { redirect } from "next/navigation";
import { CvToolApp } from "@/components/cv-tool/CvToolApp";
import { getCvSession } from "@/lib/cv-tool/auth";
import { notionExportStatus } from "@/lib/cv-tool/notion-export";

export default async function CvToolPage() {
  const session = await getCvSession();
  if (!session) redirect("/cv-tool/login");
  return <CvToolApp email={session.email} notionStatus={notionExportStatus()} />;
}
