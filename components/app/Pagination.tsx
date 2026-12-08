"use client";

import { useState } from "react";
import { PageBar } from "@/components/app/PageBar";

// 10 rows a page, so one page fits on a screen and people page instead of scrolling (D-089).
export const PAGE_SIZE = 10;

/**
 * Shows long lists a page at a time so the browser renders only what is visible (D-053).
 * A new tab, filter or search (`resetKey`) starts again at page 1.
 */
export function usePagination<T>(items: T[], { pageSize = PAGE_SIZE, resetKey = "" }: { pageSize?: number; resetKey?: string } = {}) {
  const [page, setPage] = useState(1);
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

/** Client-side list paging: numbered page bar (D-089). */
export function Pagination({ label = "rows", ...pages }: ReturnType<typeof usePagination<unknown>> & { label?: string }) {
  return <PageBar {...pages} label={label} />;
}
