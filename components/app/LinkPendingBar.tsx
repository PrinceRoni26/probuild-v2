"use client";

import { useLinkStatus } from "next/link";

/** Put inside a relatively positioned <Link>: a thin pulsing bar while its navigation is pending. */
export function LinkPendingBar() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-primary/60 transition-opacity duration-150 motion-safe:animate-pulse ${pending ? "opacity-100" : "opacity-0"}`}
    />
  );
}
