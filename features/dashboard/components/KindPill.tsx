import type { DecisionKind } from "@/features/dashboard/utils/decisions";

export const KIND_SHORT: Record<DecisionKind, string> = { price: "Price", request: "Request", estimate: "Estimate", expense: "Expense" };

/** Small label for what kind of decision a row is. One style for every kind (D-084). */
export function KindPill({ kind, label }: { kind: DecisionKind; label?: string }) {
  return <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-foreground ring-1 ring-border">{label ?? KIND_SHORT[kind]}</span>;
}
