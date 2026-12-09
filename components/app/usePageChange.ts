"use client";

import { useEffect, useRef, useState, useTransition } from "react";

/**
 * Page-bar behaviour shared by every paged list (D-112): the tapped page lights up at once, the new rows render in
 * the background so the screen stays responsive, and if the top of the list is above the screen (you tapped at the
 * bottom) it is brought back into view, below the phone's sticky top bar.
 */
export function usePageChange(page: number, setPage: ((page: number) => void) | undefined) {
  const navRef = useRef<HTMLElement>(null);
  const [isPending, startTransition] = useTransition();
  const [target, setTarget] = useState<number | null>(null);
  const scrollAfter = useRef(false);

  useEffect(() => {
    if (!scrollAfter.current || isPending) return;
    scrollAfter.current = false;
    const nav = navRef.current;
    const box = nav?.closest("section, [role=table], [data-paged-list]") ?? nav?.parentElement?.parentElement;
    if (!box) return;
    const top = box.getBoundingClientRect().top;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (top < 0) window.scrollBy({ top: top - 80, behavior: reduce ? "auto" : "smooth" });
  }, [isPending, page]);

  return {
    navRef,
    isPending,
    shown: isPending && target !== null ? target : page,
    go: (next: number) => {
      setTarget(next);
      scrollAfter.current = true;
      startTransition(() => setPage?.(next));
    },
  };
}
