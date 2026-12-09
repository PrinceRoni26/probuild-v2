"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(max-width: 639px)"; // below Tailwind sm

function subscribe(onChange: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/** True on phone-width screens (below 640px); false on the server and wider screens (D-114). */
export function useIsPhone(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
}

/** Card lists show 5 a page on phones and 10 elsewhere, so a page stays about one phone screen (D-114). */
export function usePhonePageSize(wide = 10, phone = 5) {
  return useIsPhone() ? phone : wide;
}
