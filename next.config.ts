import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  // Dev tooling / Cursor browser often hits 127.0.0.1 while `next dev` binds as localhost.
  allowedDevOrigins: ["127.0.0.1"],
  turbopack: {
    root: path.join(__dirname),
  },
  images: {
    // Local /bobbie/samples only — no remote Unsplash/Picsum hosts.
    remotePatterns: [],
  },
};

export default nextConfig;
