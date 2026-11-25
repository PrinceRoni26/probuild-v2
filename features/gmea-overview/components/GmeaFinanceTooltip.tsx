import type { TooltipProps } from "recharts";
import ChartMoneyTooltip from "@/features/gmea-legacy/components/ChartMoneyTooltip";
import { formatOverviewMoney } from "@/features/gmea-overview/utils/gmeaOverviewSelectors";

export default function GmeaFinanceTooltip({ active, payload, label }: TooltipProps<number, string>) {
  return <ChartMoneyTooltip active={active} payload={payload} label={label} formatValue={formatOverviewMoney} />;
}
