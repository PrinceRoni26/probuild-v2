"use client";

import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { usePageChange } from "@/components/app/usePageChange";

/** Page numbers to show: first, last, and the pages around the current one, with gaps ("…"). */
export function pageNumbers(page: number, pageCount: number): (number | "gap")[] {
  const wanted = new Set([1, pageCount, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4].forEach((n) => wanted.add(n));
  if (page >= pageCount - 2) [pageCount - 3, pageCount - 2, pageCount - 1].forEach((n) => wanted.add(n));
  const list = [...wanted].filter((n) => n >= 1 && n <= pageCount).sort((a, b) => a - b);
  return list.flatMap((n, index) => (index > 0 && n - list[index - 1] > 1 ? ["gap" as const, n] : [n]));
}

const cell = "inline-flex h-9 min-w-9 max-sm:h-11 max-sm:min-w-11 items-center justify-center rounded-md px-2 text-sm font-medium tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

/**
 * Numbered page bar used by every list (design.md): "Showing 1–25 of 140" and ‹ 1 2 3 … 6 ›.
 * `renderPage` lets server-paged lists use links; client lists pass `setPage`.
 */
export function PageBar({ page, pageCount, from, to, total, label = "rows", setPage, hrefFor, renderLink }: {
  page: number; pageCount: number; from: number; to: number; total: number; label?: string;
  setPage?: (page: number) => void;
  hrefFor?: (page: number) => string;
  renderLink?: (href: string, className: string, children: ReactNode, ariaLabel: string, current: boolean) => ReactNode;
}) {
  const { navRef, isPending, shown, go } = usePageChange(page, setPage);

  if (pageCount <= 1) return null;
  const item = (target: number, children: ReactNode, ariaLabel: string, { current = false, disabled = false } = {}) => {
    const className = cn(cell, current ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted", disabled && "pointer-events-none opacity-40");
    if (hrefFor && renderLink) {
      // Server-paged lists: links only, no click handlers (safe in a server component).
      return disabled ? <span className={className} aria-hidden>{children}</span> : renderLink(hrefFor(target), className, children, ariaLabel, current);
    }
    return (
      <button type="button" className={className} aria-label={ariaLabel} aria-current={current ? "page" : undefined}
        disabled={disabled} onClick={() => go(target)}>
        {children}
      </button>
    );
  };
  return (
    <nav ref={navRef} aria-label="Pages" aria-busy={isPending || undefined} className="flex flex-wrap items-center justify-between gap-2 px-1 py-2 text-sm text-muted-foreground">
      <span className="tabular-nums">Showing {from}–{to} of {total} {label}</span>
      <div className="flex flex-wrap items-center gap-1">
        {item(shown - 1, <ChevronLeft className="size-4" aria-hidden />, "Previous page", { disabled: shown <= 1 })}
        {pageNumbers(shown, pageCount).map((n, index) => n === "gap"
          ? <span key={`gap-${index}`} className="px-1" aria-hidden>…</span>
          : <span key={n}>{item(n, n, `Page ${n}`, { current: n === shown })}</span>)}
        {item(shown + 1, <ChevronRight className="size-4" aria-hidden />, "Next page", { disabled: shown >= pageCount })}
      </div>
    </nav>
  );
}

