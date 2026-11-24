import type { MetadataRoute } from "next";

/** Lets phones install ProBuild to the Home Screen (needed for push on iPhone). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ProBuild — Prodisenyo Builders",
    short_name: "ProBuild",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0D3B40",
    icons: [
      { src: "/icon.png", sizes: "any", type: "image/png" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
