import { CalendarRange, CircleCheck, Truck } from "lucide-react-gmea";
import type { GmeaRental, RentalEquipment } from "@/features/gmea-rentals/types";

export default function GmeaRentalsSummary({
  rentals,
  equipment,
}: {
  rentals: GmeaRental[];
  equipment: RentalEquipment[];
}) {
  const entries = [
    {
      label: "Rentals",
      value: rentals.length,
      icon: CalendarRange,
      tone: "text-brand-600",
    },
    {
      label: "Active rentals",
      value: rentals.filter((rental) => rental.status === "active").length,
      icon: CircleCheck,
      tone: "text-[#1484c7]",
    },
    {
      label: "Active equipment",
      value: equipment.filter((item) => item.is_active).length,
      icon: Truck,
      tone: "text-[#dc8506]",
    },
  ];

  return (
    <section
      aria-label="Rentals summary"
      className="grid gap-3.5 sm:grid-cols-3"
    >
      {entries.map(({ label, value }) => (
        <article
          key={label}
          className="min-w-0 rounded-xl border bg-card p-4 shadow-xs sm:min-h-[84px]"
        >
          <div className="flex items-center gap-2">
            
            <p className="truncate text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {label}
            </p>
          </div>
          <p className="mt-2 text-xl font-semibold tracking-tight text-foreground tabular-nums">
            {value}
          </p>
        </article>
      ))}
    </section>
  );
}
