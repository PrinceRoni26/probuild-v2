"use client";

import { useState } from "react";
import WorkspaceTabSwitch from "@/features/gmea-legacy/workspace/WorkspaceTabSwitch";
import CeoListPagination from "@/features/gmea-legacy/ceo-workspace/components/CeoListPagination";
import CeoPageHeader from "@/features/gmea-legacy/ceo-workspace/components/CeoPageHeader";
import styles from "@/features/gmea-legacy/workspace/workspace.module.css";
import { useCeoGmeaPortfolio } from "@/features/gmea-projects/hooks/useCeoGmeaPortfolio";
import type { GmeaProject } from "@/features/gmea-projects/types";
import CeoGmeaProjectFilters from "@/features/gmea-projects/components/CeoGmeaProjectFilters";
import GmeaProjectAnalytics from "@/features/gmea-projects/components/GmeaProjectAnalytics";
import CeoGmeaProjectsTable from "@/features/gmea-projects/components/CeoGmeaProjectsTable";
import GmeaProjectMetricSummary from "@/features/gmea-projects/components/GmeaProjectMetricSummary";

export default function CeoGmeaProjectsPageClient({ projects }: { projects: GmeaProject[] }) {
  const portfolio = useCeoGmeaPortfolio(projects);
  const [view, setView] = useState<"projects" | "analytics">("projects");
  return <div className="min-h-screen bg-[#f5f6f8] p-4 sm:p-6">
    <div className="mx-auto max-w-[1600px] space-y-5">
      <CeoPageHeader eyebrow="GMEA / Projects" title="Projects" description="Track GMEA project costs and collections." />
      <WorkspaceTabSwitch label="GMEA project views" value={view} onChange={setView}
        items={[{ value: "projects", label: "Projects" }, { value: "analytics", label: "Analytics" }]} />
      <GmeaProjectMetricSummary projects={portfolio.portfolioProjects} />
      {view === "analytics" ? <GmeaProjectAnalytics data={portfolio.data} months={portfolio.months} onMonthsChange={portfolio.setMonths} /> : <section aria-label="Projects" className={styles.panel}>
        <CeoGmeaProjectFilters tab={portfolio.tab} tabCounts={portfolio.tabCounts} query={portfolio.query} filter={portfolio.filter} sort={portfolio.sort} clients={portfolio.clients}
          onTabChange={portfolio.setTab} onQueryChange={portfolio.setQuery} onFilterChange={portfolio.setFilter} onSortChange={portfolio.changeSort} hasFilters={portfolio.hasFilters} onReset={portfolio.reset} />
        <CeoGmeaProjectsTable projects={portfolio.pagination.pageRows} totalProjects={portfolio.visible} sort={portfolio.sort} direction={portfolio.direction} onSort={portfolio.toggleSort} />
        <CeoListPagination {...portfolio.pagination} total={portfolio.visible.length} noun="projects" label="GMEA project table" />
      </section>}
    </div>
  </div>;
}
