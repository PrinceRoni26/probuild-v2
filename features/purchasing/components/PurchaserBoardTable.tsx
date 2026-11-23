"use client";

import { StatusBadge } from "@/components/app/StatusBadge";
import { formatDate } from "@/lib/dates";
import { formatQuantity } from "@/lib/money";
import { cn } from "@/lib/utils";
import { STAGE_META, type BoardItem } from "@/features/purchasing/utils/purchaserBoard";
import { QuantityBar } from "@/features/purchasing/components/QuantityBar";

/** Desktop list. Each row selects the request; the detail panel holds the action. */
export function PurchaserBoardTable({
  items, selectedId, onSelect,
}: {
  items: BoardItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <table className="w-full table-fixed text-sm">
      <caption className="sr-only">Purchase requests. Select a row to see its details and next step.</caption>
      <thead className="border-y bg-muted/50 text-left text-xs tracking-wide text-muted-foreground uppercase">
        <tr>
          <th scope="col" className="w-[34%] px-4 py-2.5 font-semibold">Item · project</th>
          <th scope="col" className="w-[26%] px-3 py-2.5 font-semibold">Where it is</th>
          <th scope="col" className="w-[24%] px-3 py-2.5 font-semibold">Received of approved</th>
          <th scope="col" className="w-[16%] px-3 py-2.5 font-semibold">Needed by</th>
        </tr>
      </thead>
      <tbody className="divide-y">
        {items.map((item) => {
          const { request } = item;
          const selected = item.request.id === selectedId;
          return (
            <tr
              key={request.id}
              className={cn(
                "relative align-top transition-colors hover:bg-muted/40",
                selected && "bg-brand-soft shadow-[inset_3px_0_0_var(--primary)] hover:bg-brand-soft",
              )}
            >
              <td className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => onSelect(request.id)}
                  aria-pressed={selected}
                  className="text-left after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                >
                  <span className="text-xs text-muted-foreground">#{request.request_no} </span>
                  <span className="font-semibold">{request.item_name}</span>
                </button>
                <p className="truncate text-xs text-muted-foreground">
                  {item.projectName} · {request.orders.length === 0 ? "no orders yet" : `${request.orders.length} ${request.orders.length === 1 ? "order" : "orders"}`}
                </p>
              </td>
              <td className="px-3 py-3">
                <StatusBadge label={item.stageLabel} tone={STAGE_META[item.stage].tone} />
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{item.whereText}</p>
              </td>
              <td className="px-3 py-3">
                <QuantityBar segments={item.segments} className="mt-1.5" />
                <p className="mt-1.5 text-xs text-muted-foreground">
                  <strong className="text-foreground tabular-nums">{formatQuantity(item.quantities.received)}</strong> of{" "}
                  {formatQuantity(item.quantities.approved)} {request.unit}
                  {item.quantityText ? ` · ${item.quantityText}` : ""}
                </p>
              </td>
              <td className="px-3 py-3">
                <p className="tabular-nums">{formatDate(request.needed_by)}</p>
                {item.due ? <p className={cn("text-xs", item.due.late ? "font-semibold text-danger" : "text-muted-foreground")}>{item.due.text}</p> : null}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
