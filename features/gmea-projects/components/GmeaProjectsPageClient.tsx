"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { LuChevronDown as ChevronDown, LuListFilter as ListFilter, LuSearch as Search } from "react-icons/lu";
import { getGmeaProjectsDataAction } from "@/actions/gmeaProjects";
import type { GmeaProject } from "@/features/gmea-projects/types";
import { projectSummary, sumMoney } from "@/features/gmea-projects/utils/gmeaCalculations";
import { filterPortfolioProjects, selectPortfolioClients } from "@/features/gmea-projects/utils/gmeaPortfolioFilters";
import GmeaDialog from "@/features/gmea-projects/components/GmeaDialog";
import GmeaPortfolioHero from "@/features/gmea-projects/components/GmeaPortfolioHero";
import GmeaPortfolioStats from "@/features/gmea-projects/components/GmeaPortfolioStats";
import GmeaProjectForm from "@/features/gmea-projects/components/GmeaProjectForm";
import GmeaProjectOverview from "@/features/gmea-projects/components/GmeaProjectOverview";
import GmeaProjectPortfolioCard from "@/features/gmea-projects/components/GmeaProjectPortfolioCard";
import { Pagination, usePagination } from "@/components/app/Pagination";

export default function GmeaProjectsPageClient({
  projects,
  canEdit,
}: {
  projects: GmeaProject[];
  canEdit: boolean;
}) {
  const { data: liveProjects = projects } = useSWR(
    "gmea-projects:list",
    getGmeaProjectsDataAction,
    {
      fallbackData: projects,
      revalidateOnFocus: false,
      refreshInterval: canEdit ? 0 : 30000,
    },
  );
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"active" | "completed" | "all">("active");
  const [create, setCreate] = useState(false);
  const [details, setDetails] = useState<GmeaProject | null>(null);

  const visible = useMemo(() => {
    const byStatus = statusFilter === "all"
      ? liveProjects
      : liveProjects.filter((project) => project.status === statusFilter);
    return filterPortfolioProjects(byStatus, query, filter);
  }, [filter, liveProjects, query, statusFilter]);
  const clients = useMemo(() => selectPortfolioClients(liveProjects), [liveProjects]);
  const hasFilters = Boolean(query.trim()) || filter !== "all" || statusFilter !== "active";
  // 6 cards a page (D-089).
  const pages = usePagination(visible, { pageSize: 6, resetKey: visible.map((project) => project.id).join(",") });

  const activeProjects = liveProjects.filter((project) => project.status === "active");
  const completedCount = liveProjects.length - activeProjects.length;
  const summaries = activeProjects.map(projectSummary);
  const contractTotal = sumMoney(summaries.map((summary) => summary.contract));
  const expenseTotal = sumMoney(summaries.map((summary) => summary.expenses));

  return (
    <div className="">
      <div className="space-y-6">
        <GmeaPortfolioHero canEdit={canEdit} onCreate={() => setCreate(true)} />
        <GmeaPortfolioStats
          projectCount={activeProjects.length}
          contractTotal={contractTotal}
          expenseTotal={expenseTotal}
        />

        <section className="pt-3" aria-labelledby="gmea-project-list-heading">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 id="gmea-project-list-heading" className="text-[20px] font-bold tracking-[-0.035em] text-slate-950">
                {statusFilter === "active" ? "Active projects" : statusFilter === "completed" ? "Completed projects" : "All projects"}
              </h2>
              <p aria-live="polite" className="mt-0.5 text-xs text-slate-500">
                {visible.length} {visible.length === 1 ? "project" : "projects"}
                {hasFilters ? ` of ${liveProjects.length} shown` : " in your portfolio"}
                {hasFilters && (
                  <button type="button" onClick={() => { setQuery(""); setFilter("all"); setStatusFilter("active"); }} className="ml-3 rounded-sm text-teal-700 underline underline-offset-2 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-teal-700">
                    Clear filters
                  </button>
                )}
              </p>
              <div className="mt-3 inline-flex gap-1 rounded-lg bg-muted p-1" aria-label="Filter by project status">
                {([
                  ["active", "Active", activeProjects.length],
                  ["completed", "Completed", completedCount],
                  ["all", "All", liveProjects.length],
                ] as const).map(([value, label, count]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={statusFilter === value}
                    onClick={() => setStatusFilter(value)}
                    className={"flex min-h-8 items-center rounded-md px-3 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none " + (statusFilter === value ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")}
                  >
                    {label} ({count})
                  </button>
                ))}
              </div>
            </div>

            <div className="flex w-full flex-col gap-2.5 sm:max-w-[560px] sm:flex-row">
              <label className="relative min-w-0 flex-1">
                <span className="sr-only">Search projects</span>
                <Search aria-hidden="true" size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  aria-label="Search projects"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-4 text-sm text-slate-900 shadow-[0_8px_24px_-20px_rgba(15,23,42,.32)] outline-hidden placeholder:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                  placeholder="Search project, client, or location..."
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
              <label className="relative shrink-0">
                <span className="sr-only">Filter projects</span>
                <ListFilter className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-slate-700" size={17} />
                <select
                  aria-label="Filter projects"
                  className="h-11 w-full appearance-none truncate rounded-xl border border-slate-200 bg-white py-0 pl-10 pr-9 text-sm font-semibold text-slate-700 shadow-[0_8px_24px_-20px_rgba(15,23,42,.32)] outline-hidden focus:border-teal-500 focus:ring-2 focus:ring-teal-100 sm:w-52"
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                >
                  <option value="all">All projects</option>
                  <optgroup label="Expenses">
                    <option value="with-expenses">With expenses</option>
                    <option value="without-expenses">No expenses yet</option>
                    <option value="over-contract">Expenses over contract</option>
                    {!canEdit && <option value="new">Unread expenses</option>}
                  </optgroup>
                  <optgroup label="Client">
                    <option value="missing-client">Client not set</option>
                    {clients.map((client) => <option key={client} value={`client:${client}`}>{client}</option>)}
                  </optgroup>
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" size={15} />
              </label>
            </div>
          </div>

          {visible.length ? (
            <>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {pages.pageItems.map((project) => (
                <GmeaProjectPortfolioCard
                  key={project.id}
                  project={project}
                  canEdit={canEdit}
                  onDetails={() => setDetails(project)}
                />
              ))}
            </div>
            <Pagination {...pages} label="projects" />
            </>
          ) : (
            <div className="mt-4 rounded-[16px] border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
              <p className="text-sm font-semibold text-slate-900">No projects found</p>
              <p className="mt-1 text-xs text-slate-500">
                {liveProjects.length ? "Try a different search or filter." : "Your GMEA workspace is ready for its first project."}
              </p>
            </div>
          )}
        </section>
      </div>

      {create && <GmeaProjectForm onClose={() => setCreate(false)} />}
      {details && (
        <GmeaDialog title={details.title} onClose={() => setDetails(null)}>
          <GmeaProjectOverview project={details} />
        </GmeaDialog>
      )}
    </div>
  );
}
