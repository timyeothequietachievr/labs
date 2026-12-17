import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: {
    absolute: "Bobbie admin (localhost)",
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function BobbieAdminLayout({ children }: { children: ReactNode }) {
  return children;
}
