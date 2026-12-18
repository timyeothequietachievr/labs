import type { NextConfig } from "next";
import path from "path";

function bobbieRemotePatterns() {
  const base = process.env.NEXT_PUBLIC_BOBBIE_MEDIA_BASE?.trim();
  if (!base) return [] as NonNullable<NextConfig["images"]>["remotePatterns"];

  try {
    const url = new URL(base);
    if (url.protocol !== "http:" && url.protocol !== "https:") return [];
    return [
      {
        protocol: url.protocol.replace(":", "") as "http" | "https",
        hostname: url.hostname,
        port: url.port || undefined,
        pathname: "/**",
      },
    ];
  } catch {
    return [];
  }
}

const nextConfig: NextConfig = {
  // Dev tooling / Cursor browser often hits 127.0.0.1 while `next dev` binds as localhost.
  allowedDevOrigins: ["127.0.0.1"],
  turbopack: {
    root: path.join(__dirname),
  },
  images: {
    // Local samples by default; allow R2/CDN host when NEXT_PUBLIC_BOBBIE_MEDIA_BASE is set.
    remotePatterns: bobbieRemotePatterns(),
  },
};

export default nextConfig;
