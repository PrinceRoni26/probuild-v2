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
    // Keep pages the user already opened in the browser for 3 minutes, so going back to a tab
    // or page shows it at once instead of a skeleton (D-051). Every save (server action +
    // revalidatePath), a new notification (router.refresh) and signing in or out clear it,
    // so the user never sees their own change missing.
    staleTimes: { dynamic: 180, static: 300 },
  },
};

export default nextConfig;
