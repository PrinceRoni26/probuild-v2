"use client";

import { useMemo } from "react";
import useSWR from "swr";
import { getGmeaOverviewDataAction } from "@/actions/gmeaOverview";
import type { GmeaOverviewData } from "@/features/gmea-overview/types";
import {
  buildGmeaOverview,
  selectGmeaOverviewActivity,
  selectGmeaOverviewAlerts,
} from "@/features/gmea-overview/utils/gmeaOverviewSelectors";
import GmeaOverviewDivisions from "@/features/gmea-overview/components/GmeaOverviewDivisions";
import GmeaOverviewFinance from "@/features/gmea-overview/components/GmeaOverviewFinance";
import GmeaOverviewHeader from "@/features/gmea-overview/components/GmeaOverviewHeader";
import GmeaOverviewOperations from "@/features/gmea-overview/components/GmeaOverviewOperations";
import GmeaOverviewSummary from "@/features/gmea-overview/components/GmeaOverviewSummary";

export default function GmeaOverviewPage({
  initialData,
  canEdit,
}: {
  initialData: GmeaOverviewData;
  canEdit: boolean;
}) {
  const { data = initialData } = useSWR(
    "gmea-overview:data",
    getGmeaOverviewDataAction,
    {
      fallbackData: initialData,
      revalidateOnFocus: !canEdit,
      refreshInterval: canEdit ? 0 : 30000,
    },
  );
  const summary = useMemo(() => buildGmeaOverview(data), [data]);
  const activity = useMemo(() => selectGmeaOverviewActivity(data), [data]);
  const alerts = useMemo(
    () => selectGmeaOverviewAlerts(data, new Date().toISOString().slice(0, 10)),
    [data],
  );

  return (
    <main className="min-h-full bg-white px-4 py-5 sm:px-6 sm:py-6 lg:px-7 xl:px-8">
      <div className="mx-auto max-w-[1440px] space-y-4">
        <GmeaOverviewHeader />
        <GmeaOverviewSummary summary={summary} />
        <GmeaOverviewDivisions divisions={summary.divisions} />
        <GmeaOverviewFinance divisions={summary.divisions} />
        <GmeaOverviewOperations activity={activity} alerts={alerts} />
      </div>
    </main>
  );
}
