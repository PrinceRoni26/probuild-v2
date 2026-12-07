import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Previous / next links for lists paged on the server with `?page=` (D-053).
 * `hrefFor(n)` builds the link for page n, keeping the page's other filters.
 */
export function PageLinks({ page, pageCount, total, pageSize, hrefFor, label = "rows" }: {
  page: number; pageCount: number; total: number; pageSize: number; hrefFor: (page: number) => string; label?: string;
}) {
  if (pageCount <= 1) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const link = (target: number, enabled: boolean, children: React.ReactNode) => enabled
    ? <Link href={hrefFor(target)} className={buttonVariants({ variant: "outline", size: "sm" })}>{children}</Link>
    : <span aria-disabled className={cn(buttonVariants({ variant: "outline", size: "sm" }), "pointer-events-none opacity-50")}>{children}</span>;
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-2 px-1 py-2 text-sm text-muted-foreground">
      <span className="tabular-nums">Showing {from}–{to} of {total} {label}</span>
      <div className="flex items-center gap-2">
        {link(page - 1, page > 1, <><ChevronLeft aria-hidden /> Previous</>)}
        <span className="tabular-nums">Page {page} of {pageCount}</span>
        {link(page + 1, page < pageCount, <>Next <ChevronRight aria-hidden /></>)}
      </div>
    </nav>
  );
}
