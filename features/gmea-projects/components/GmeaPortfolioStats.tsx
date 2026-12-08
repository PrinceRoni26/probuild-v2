import { LuChartNoAxesColumnIncreasing as BarChart3, LuBriefcaseBusiness as BriefcaseBusiness, LuCoins as Coins } from "react-icons/lu";
import { formatMoney } from "@/features/gmea-projects/utils/gmeaCalculations";

export default function GmeaPortfolioStats({
  projectCount,
  contractTotal,
  expenseTotal,
}: {
  projectCount: number;
  contractTotal: number;
  expenseTotal: number;
}) {
  const stats = [
    {
      label: "Active projects",
      value: String(projectCount),
      icon: BriefcaseBusiness,
      tone: "text-brand-600",
    },
    {
      label: "Contract amount",
      value: formatMoney(contractTotal),
      icon: BarChart3,
      tone: "text-[#1484c7]",
    },
    {
      label: "Total expenses",
      value: formatMoney(expenseTotal),
      icon: Coins,
      tone: "text-[#dc8506]",
    },
  ];

  return (
    <section aria-label="Portfolio summary" className="grid gap-3.5 sm:grid-cols-3">
      {stats.map(({ label, value }) => (
        <article key={label} className="min-w-0 rounded-xl border bg-card p-4 shadow-xs sm:min-h-[84px]">
          <div className="flex items-center gap-2">
            
            <p className="truncate text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</p>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <p className="truncate text-xl font-semibold tracking-tight text-foreground tabular-nums">{value}</p>
          </div>
        </article>
      ))}
    </section>
  );
}
