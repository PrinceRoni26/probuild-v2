"use client";

import { useMemo, useState } from "react";
import { buildRentalReportingWeeks } from "@/features/gmea-rentals/utils/rentalReportingWeeks";
import type { GmeaRental, RentalOperationsData } from "@/features/gmea-rentals/types";
import WorkspaceTabSwitch from "@/features/gmea-legacy/workspace/WorkspaceTabSwitch";
import GmeaRentalExpenseLedger from "@/features/gmea-rentals/components/GmeaRentalExpenseLedger";
import GmeaRentalWeeklyReports from "@/features/gmea-rentals/components/GmeaRentalWeeklyReports";
import RentalExpenseAnalytics from "@/features/gmea-rentals/components/RentalExpenseAnalytics";

export default function GmeaRentalExpensesWorkspace({ operations, rentals, canEdit }: {
  operations: RentalOperationsData; rentals: GmeaRental[]; canEdit: boolean;

}) {
  const [view, onViewChange] = useState<"monthly" | "weekly" | "history" | "analytics">("monthly");
  const weeks = useMemo(() => buildRentalReportingWeeks(operations.expenses), [operations.expenses]);
  const [month, onMonthChange] = useState(() => buildRentalReportingWeeks(operations.expenses).at(-1)?.month
    || new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" }).slice(0, 7));
  return <section aria-label="Rental expense workspace">
    <div className="px-4 pt-4 sm:px-5"><WorkspaceTabSwitch label="Rental expense views" value={view} onChange={onViewChange}
      items={[{ value: "monthly", label: "Monthly Overview" }, { value: "weekly", label: "Weekly" }, { value: "history", label: "History" }, { value: "analytics", label: "Analytics" }]} /></div>
    {view === "analytics" ? <RentalExpenseAnalytics weeks={weeks} month={month} onMonthChange={onMonthChange} />
      : view === "history" ? <GmeaRentalExpenseLedger operations={operations} rentals={rentals} canEdit={canEdit} initialPeriod="all" historical />
      : <GmeaRentalWeeklyReports operations={operations} canEdit={canEdit} view={view} onViewWeek={() => onViewChange("weekly")}
        reportingMonth={month} onReportingMonthChange={onMonthChange} />}
  </section>;
}
