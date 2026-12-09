import { formatDate } from "@/lib/dates";
import { formatQuantity } from "@/lib/money";
import { CONDITION_LABELS } from "@/features/purchasing/utils/purchaseStatus";
import { deliverySummary } from "@/features/purchasing/utils/orderProgress";
import type { OrderWithDeliveries } from "@/types/app";

/** Delivery side of an order (recorded by the site engineer). */
export function OrderDeliveryCard({
  order, unit, neededBy, today, dense = false,
}: {
  order: OrderWithDeliveries;
  unit: string;
  neededBy: string;
  today: string;
  dense?: boolean;
}) {
  const d = deliverySummary(order, neededBy, today);
  return (
    <section aria-label="Delivery" className={dense ? "grid content-start gap-1.5" : "grid content-start gap-3 rounded-xl border bg-card p-4"}>
      {dense ? (
        <h4 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Delivery · <span className="normal-case tracking-normal text-foreground tabular-nums">{formatQuantity(d.delivered)} of {formatQuantity(d.ordered)} {unit}</span></h4>
      ) : (<>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="font-semibold text-brand-deep">Delivery</h4>
        <span className="text-xs text-muted-foreground">Recorded by the site engineer</span>
      </div>
      <p>
        <span className="font-heading text-3xl font-bold tabular-nums text-brand-deep">{formatQuantity(d.delivered)}</span>
        <span className="text-sm text-muted-foreground"> of {formatQuantity(d.ordered)} {unit} received</span>
      </p>
      <div aria-hidden className="h-2 overflow-hidden rounded-full bg-border">
        <span className="block h-full bg-primary" style={{ width: `${d.pct}%` }} />
      </div>
      </>)}
      {order.deliveries.length ? (
        <ul className={dense ? "grid gap-1 text-sm" : "divide-y text-sm"}>
          {order.deliveries.map((delivery) => (
            <li key={delivery.id} className={dense ? "flex justify-between gap-3" : "flex justify-between gap-3 py-2"}>
              <span className="tabular-nums">
                {formatDate(delivery.delivery_date)} · {formatQuantity(delivery.quantity)} {unit}
                {delivery.notes ? <span className="block text-xs text-muted-foreground">{delivery.notes}</span> : null}
              </span>
              <span className={delivery.condition === "good" ? "font-medium text-success" : "font-medium text-danger"}>
                {delivery.condition === "good" ? "Good" : CONDITION_LABELS[delivery.condition]}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Nothing delivered yet.</p>
      )}
      {order.closed_short ? (
        <p className="text-sm text-muted-foreground">Closed short: {order.close_reason}. The full order amount still counts.</p>
      ) : d.outstanding > 0 ? (
        <p className="flex justify-between gap-3 text-sm text-muted-foreground">
          <span>{formatQuantity(d.outstanding)} {unit} still to arrive</span>
          {d.lateText ? <span className="font-medium text-danger">{d.lateText}</span> : null}
        </p>
      ) : null}
    </section>
  );
}
