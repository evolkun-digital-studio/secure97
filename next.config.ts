import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  /* config options here */
  cacheComponents: true,
  experimental: {
    // media uploads allow up to 8 MB per image (lib/server/media-store.ts)
    serverActions: { bodySizeLimit: "9mb" },
  },
  partialPrefetching: true,
  images: {
    // game art served by the live Secure 97 site
    remotePatterns: [
      new URL("https://csnva-images-329712896.s3.eu-north-1.amazonaws.com/**"),
      // admin media uploads (Cloudflare R2 public bucket)
      new URL("https://pub-e8e27958f6474c72b060ff645f8731e4.r2.dev/**"),
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
