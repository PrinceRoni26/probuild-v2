"use client";

import Link from "next/link";
import { PageBar } from "@/components/app/PageBar";

/**
 * Numbered page links for lists paged on the server with `?page=` (D-053, D-089).
 * `hrefFor(n)` builds the link for page n, keeping the page's other filters.
 */
export function PageLinks({ page, pageCount, total, pageSize, hrefFor, label = "rows" }: {
  page: number; pageCount: number; total: number; pageSize: number; hrefFor: (page: number) => string; label?: string;
}) {
  return (
    <PageBar page={page} pageCount={pageCount} total={total} label={label} hrefFor={hrefFor}
      from={total === 0 ? 0 : (page - 1) * pageSize + 1} to={Math.min(page * pageSize, total)}
      renderLink={(href, className, children, ariaLabel, current) => (
        <Link href={href} className={className} aria-label={ariaLabel} aria-current={current ? "page" : undefined}>{children}</Link>
      )} />
  );
}
