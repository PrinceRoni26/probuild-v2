import type { NextConfig } from "next";

// cacheComponents is off: every page depends on the signed-in user and RLS,
// so pages render dynamically per request (see docs/spec/decisions.md D-015).
const nextConfig: NextConfig = {
  serverExternalPackages: ["exceljs"],
  turbopack: {
    rules: {
      "*.css": {
        // CSS modules (GMEA screens, D-043) contain no Tailwind syntax; leaving them to
        // Next.js keeps their class names scoped. Rewriting them "as *.css" drops that.
        condition: { not: { path: "*.module.css" } },
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    serverActions: { bodySizeLimit: "20mb" },
  },
};

export default nextConfig;
