import type { NextConfig } from "next";

// cacheComponents is off: every page depends on the signed-in user and RLS,
// so pages render dynamically per request (see docs/spec/decisions.md D-015).
const nextConfig: NextConfig = {
  serverExternalPackages: ["exceljs"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    serverActions: { bodySizeLimit: "12mb" },
  },
};

export default nextConfig;
