import type { Metadata } from "next";
import type { ReactNode } from "react";
import { BobbiePostHog } from "@/components/bobbie/BobbiePostHog";

const BOBBIE_TITLE = "Bobbie · 2014 - 2026";
const BOBBIE_DESCRIPTION =
  "A living photo tribute — soft fades, quiet motion, and a place to leave a comment.";
const BOBBIE_URL = "https://bobbie.thequietachievr.com/bobbie";

export const metadata: Metadata = {
  title: {
    absolute: BOBBIE_TITLE,
  },
  description: BOBBIE_DESCRIPTION,
  openGraph: {
    type: "website",
    locale: "en_AU",
    siteName: "Bobbie",
    title: BOBBIE_TITLE,
    description: BOBBIE_DESCRIPTION,
    url: BOBBIE_URL,
    images: [
      {
        url: "https://bobbie.thequietachievr.com/bobbie/apple-icon.png",
        width: 180,
        height: 180,
        alt: "Bobbie",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: BOBBIE_TITLE,
    description: BOBBIE_DESCRIPTION,
    images: ["https://bobbie.thequietachievr.com/bobbie/apple-icon.png"],
  },
};

export default function BobbieLayout({ children }: { children: ReactNode }) {
  return <BobbiePostHog>{children}</BobbiePostHog>;
}
