import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  // Dev tooling / Playwright often hits 127.0.0.1 while `next dev` binds as localhost.
  allowedDevOrigins: ["127.0.0.1"],
  turbopack: {
    root: path.join(__dirname),
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "picsum.photos",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "i.picsum.photos",
        pathname: "/**",
      },
    ],
  },
};

export default nextConfig;
