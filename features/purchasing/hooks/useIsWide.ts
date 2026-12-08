"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(min-width: 1280px)"; // Tailwind xl

function subscribe(onChange: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/**
 * True at xl and wider, false below, null during server render.
 * Lets the board render only the table or only the cards instead of both (D-083).
 */
export function useIsWide(): boolean | null {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => null);
}
