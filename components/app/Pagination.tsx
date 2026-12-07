"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export const PAGE_SIZE = 25;

/**
 * Shows long lists a page at a time so the browser renders only what is visible (D-053).
 * Going back to page 1 happens on its own when the list shrinks (e.g. a filter changes).
 */
export function usePagination<T>(items: T[], { pageSize = PAGE_SIZE, resetKey = "" }: { pageSize?: number; resetKey?: string } = {}) {
  const [page, setPage] = useState(1);
  // A new tab, filter or search starts again at page 1 (state adjusted during render).
  const [lastKey, setLastKey] = useState(resetKey);
  if (lastKey !== resetKey) {
    setLastKey(resetKey);
    setPage(1);
  }
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(page, pageCount);
  const start = (current - 1) * pageSize;
  return {
    pageItems: items.slice(start, start + pageSize),
    page: current,
    pageCount,
    setPage,
    from: items.length === 0 ? 0 : start + 1,
    to: Math.min(start + pageSize, items.length),
    total: items.length,
  };
}

export function Pagination({ page, pageCount, setPage, from, to, total, label = "rows" }: ReturnType<typeof usePagination<unknown>> & { label?: string }) {
  if (pageCount <= 1) return null;
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-2 px-1 py-2 text-sm text-muted-foreground">
      <span className="tabular-nums">Showing {from}–{to} of {total} {label}</span>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page <= 1}>
          <ChevronLeft aria-hidden /> Previous
        </Button>
        <span className="tabular-nums">Page {page} of {pageCount}</span>
        <Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= pageCount}>
          Next <ChevronRight aria-hidden />
        </Button>
      </div>
    </nav>
  );
}
