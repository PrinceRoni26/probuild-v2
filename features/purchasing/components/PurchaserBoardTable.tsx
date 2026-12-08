"use client";

import { StatusBadge } from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/dates";
import { formatQuantity } from "@/lib/money";
import { cn } from "@/lib/utils";
import { STAGE_META, type BoardItem } from "@/features/purchasing/utils/purchaserBoard";
import { QuantityBar } from "@/features/purchasing/components/QuantityBar";

/** Desktop list. A row click or "View details" shows the request in the side panel (D-083). */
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
          <th scope="col" className="w-[30%] px-4 py-2.5 font-semibold">Item · project</th>
          <th scope="col" className="w-[26%] px-3 py-2.5 font-semibold">Where it is</th>
          <th scope="col" className="w-[18%] px-3 py-2.5 font-semibold">Received</th>
          <th scope="col" className="w-[13%] px-3 py-2.5 font-semibold">Needed by</th>
          <th scope="col" className="w-32 px-3 py-2.5"><span className="sr-only">Details</span></th>
        </tr>
      </thead>
      <tbody className="divide-y">
        {items.map((item) => {
          const { request } = item;
          const selected = item.request.id === selectedId;
          return (
            <tr
              key={request.id}
              onClick={() => onSelect(request.id)}
              className={cn(
                "cursor-pointer align-top transition-colors hover:bg-muted/40",
                selected && "bg-brand-soft shadow-[inset_3px_0_0_var(--primary)] hover:bg-brand-soft",
              )}
            >
              <td className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => onSelect(request.id)}
                  aria-pressed={selected}
                  className="rounded-sm text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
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
                <p className="mt-1.5 truncate text-sm text-muted-foreground tabular-nums">{item.whereText}</p>
              </td>
              <td className="px-3 py-3">
                <QuantityBar segments={item.segments} className="mt-1.5" />
                <p className="mt-1.5 truncate text-sm text-muted-foreground" title={item.quantityText || undefined}>
                  <strong className="text-foreground tabular-nums">{formatQuantity(item.quantities.received)}</strong>
                  {" / "}{formatQuantity(item.quantities.approved)} {request.unit}
                </p>
              </td>
              <td className="px-3 py-3">
                <p className="tabular-nums">{formatDate(request.needed_by)}</p>
                {item.due ? <p className={cn("text-xs", item.due.late ? "font-semibold text-danger" : "text-muted-foreground")}>{item.due.text}</p> : null}
              </td>
              <td className="px-3 py-3 text-right">
                <Button size="sm" variant="outline" className="whitespace-nowrap" onClick={(event) => { event.stopPropagation(); onSelect(request.id); }}>
                  View details<span className="sr-only"> for request #{request.request_no}</span>
                </Button>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
