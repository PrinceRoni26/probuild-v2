import { cn } from "@/lib/utils";
import { KIND_TAG } from "@/features/accounting/utils/display";
import type { ExpenseCategory } from "@/types/app";

/** Small kind label (Labor, Equipment, Rent…). Labor and salaries are solid; others soft. Text, never color alone. */
export function KindTag({ category, className }: { category: ExpenseCategory; className?: string }) {
  const solid = category === "labor" || category === "admin_salaries";
  return (
    <span className={cn(
      "inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-xs font-semibold whitespace-nowrap",
      solid ? "border-primary/30 bg-brand-soft text-primary" : "border-primary/30 bg-brand-soft text-brand-deep",
      className,
    )}>
      {KIND_TAG[category]}
    </span>
  );
}
