import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "CV tool · Quiet Achiever Labs",
  description: "Admin CV baseline and optional job-description tailor.",
};

export default function CvToolLayout({ children }: { children: ReactNode }) {
  return <div className="cv-tool-font contents">{children}</div>;
}
