import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Bobbie · 2014 - 2026",
  description:
    "A living photo tribute — soft fades, quiet motion, and a place to leave a comment.",
};

export default function BobbieLayout({ children }: { children: ReactNode }) {
  return children;
}
