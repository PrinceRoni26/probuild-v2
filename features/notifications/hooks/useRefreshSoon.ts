"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

/** Re-renders the current page with fresh data, at most once per burst of updates. */
export function useRefreshSoon(delayMs = 700) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  return useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => router.refresh(), delayMs);
  }, [router, delayMs]);
}

/** Sound is allowed only after the first tap on the page. */
export function useUnlockAudioOnTap(unlock: () => void) {
  useEffect(() => {
    const once = () => unlock();
    document.addEventListener("pointerdown", once, { once: true });
    document.addEventListener("keydown", once, { once: true });
    return () => {
      document.removeEventListener("pointerdown", once);
      document.removeEventListener("keydown", once);
    };
  }, [unlock]);
}
