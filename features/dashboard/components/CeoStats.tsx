import { Stat } from "@/components/app/PageHeader";
import { StatBand } from "@/components/app/StatBand";
import { formatPeso } from "@/lib/money";
import type { DashboardStats, HealthRow } from "@/features/dashboard/utils/projectHealth";

const shortName = (name: string) => name.split(",")[0].split(" ").slice(0, 2).join(" ");

/** Four headline numbers (desktop/tablet) and a three-tile band (phone). */
export function CeoStats({ stats, health }: { stats: DashboardStats; health: HealthRow[] }) {
  const lateText = stats.late.length
    ? stats.late.slice(0, 2).map((entry) => `${shortName(entry.itemName)} (${entry.days} ${entry.days === 1 ? "day" : "days"})`).join(" · ")
    : "Nothing overdue";
  const ahead = health.find((row) => row.spendingAhead);
  const watch = ahead ? `${ahead.name.split(" ")[0]} spending ahead` : health.some((row) => row.late) ? "Late deliveries" : "On track";

  return (
    <>
      <StatBand
        tiles={[
          { label: "Waiting for you", value: String(stats.waiting), accent: stats.waiting > 0 },
          { label: "Late deliveries", value: String(stats.late.length) },
          { label: "Watch", value: watch },
        ]}
      />
      <div className="hidden gap-3 md:grid md:grid-cols-2 xl:grid-cols-4">
        <Stat label="Waiting for you" value={stats.waiting} emphasis={stats.waiting > 0}
          hint={stats.oldestAge ? <span className="text-warning">Oldest is waiting {stats.oldestAge}</span> : "All caught up"} />
        <Stat label="Active projects" value={stats.active} hint={`${stats.planning} planning · ${stats.onHold} on hold`} />
        <Stat label="Ordered, not yet delivered" value={formatPeso(stats.arrivingCents).replace(/\.00$/, "")}
          hint={`${stats.arrivingOrders} ${stats.arrivingOrders === 1 ? "order" : "orders"} still arriving`} />
        <Stat label="Late deliveries" value={<span className={stats.late.length ? "text-danger" : ""}>{stats.late.length}</span>} hint={lateText} />
      </div>
    </>
  );
}
