"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

function isApple() {
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const platform = nav.userAgentData?.platform || nav.platform || nav.userAgent;
  return /mac|iphone|ipad|ipod/i.test(platform);
}

/**
 * The label for a Ctrl/⌘ shortcut on this computer: "⌘K" on a Mac, "Ctrl+K" on Windows and
 * everything else. Null while rendering on the server, so the page does not flash the wrong one.
 */
export function useShortcutLabel(key: string) {
  const apple = useSyncExternalStore(noop, isApple, () => null);
  if (apple === null) return null;
  return apple ? `⌘${key}` : `Ctrl+${key}`;
}
