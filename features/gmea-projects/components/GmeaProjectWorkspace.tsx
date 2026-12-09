"use client";
import { useState } from "react";
import useSWR from "swr";
import Link from "next/link";
import { ArrowLeft, CalendarDays, ChartPie, CheckCircle2, Pencil, ReceiptText, RotateCcw, Trash2 } from "lucide-react-gmea";
import { getGmeaProjectDataAction } from "@/actions/gmeaProjects";
import type { GmeaExpenseOptions, GmeaProject } from "@/features/gmea-projects/types";
import { secondaryClass } from "@/features/gmea-projects/utils/gmeaConstants";
import { useGmeaMutation } from "@/features/gmea-projects/hooks/useGmeaMutation";
import GmeaSummaryCards from "@/features/gmea-projects/components/GmeaSummaryCards";
import GmeaProjectForm from "@/features/gmea-projects/components/GmeaProjectForm";
import GmeaExpensesSection from "@/features/gmea-projects/components/GmeaExpensesSection";
import GmeaCollectionsSection from "@/features/gmea-projects/components/GmeaCollectionsSection";
import GmeaProfitSection from "@/features/gmea-projects/components/GmeaProfitSection";
import GmeaConfirmButton from "@/features/gmea-projects/components/GmeaConfirmButton";
import GmeaProjectSidebar from "@/features/gmea-projects/components/GmeaProjectSidebar";
import { contrastTextColor, projectColor } from "@/features/gmea-projects/utils/projectAppearance";
import GmeaProjectStatusBadge from "@/features/gmea-projects/components/GmeaProjectStatusBadge";
const tabs = [
  { label: "Payment Schedule", icon: CalendarDays },
  { label: "Expenses", icon: ReceiptText },
  { label: "Contract Cost Summary", icon: ChartPie },
] as const;
type WorkspaceTab = (typeof tabs)[number]["label"];
export default function GmeaProjectWorkspace({
  project: initialProject,
  expenseOptions: initialExpenseOptions,
  canEdit,
}: {
  project: GmeaProject;
  expenseOptions: GmeaExpenseOptions;
  canEdit: boolean;
}) {
  const [tab, setTab] = useState<WorkspaceTab>("Payment Schedule"),
    [edit, setEdit] = useState(false);
  const { data } = useSWR(
    ["gmea-project", initialProject.id],
    ([, id]) => getGmeaProjectDataAction(id),
    {
      fallbackData: {
        project: initialProject,
        expenseOptions: initialExpenseOptions,
      },
      revalidateOnFocus: false,
      refreshInterval: canEdit ? 0 : 30000,
    },
  );
  const project = data?.project ?? initialProject;
  const expenseOptions = data?.expenseOptions ?? initialExpenseOptions;
  const save = useGmeaMutation(project);
  return (
    <div className="min-h-full space-y-5 bg-white p-4 sm:p-6 lg:p-8">
      <Link
        href="/gmea-projects"
        className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-foreground"
      >
        <ArrowLeft size={16} />
        GMEA projects
      </Link>
      <header className="rounded-xl border bg-card p-5 text-foreground shadow-xs flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1 basis-72">
          <div className="mt-3">
            <GmeaProjectStatusBadge status={project.status} />
          </div>
          <p
            className="mt-2 inline-flex max-w-full rounded-lg px-3 py-1.5 text-sm font-bold uppercase tracking-[0.12em]"
            style={{
              backgroundColor: projectColor(project),
              color: contrastTextColor(projectColor(project)),
            }}
          >
            {project.title}
          </p>
          <h1 className="mt-3 wrap-break-word text-2xl font-semibold">{project.name}</h1>
          <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
            {project.location}
          </p>
          <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
            {project.client || "Client not set"}
          </p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2 rounded-2xl border border-border bg-muted p-2 text-slate-900">
            <button className={secondaryClass + " gap-2 border-transparent bg-slate-50 text-brand-700"} onClick={() => setEdit(true)}>
              <Pencil size={15} aria-hidden="true" /> Edit project
            </button>
            <GmeaConfirmButton
              label={project.status === "completed" ? "Reopen project" : "Mark as done"}
              triggerLabel={project.status === "completed" ? "Reopen project" : "Mark as done"}
              triggerIcon={project.status === "completed" ? <RotateCcw size={15} aria-hidden="true" /> : <CheckCircle2 size={15} aria-hidden="true" />}
              description={project.status === "completed" ? "Move this project back to the active project list?" : "Move this project to Completed? Its financial records and history will remain available."}
              onConfirm={() => save({ kind: "project_status", value: { status: project.status === "completed" ? "active" : "completed" } })}
            />
            <GmeaConfirmButton
              label="Delete project"
              triggerLabel="Delete project"
              triggerIcon={<Trash2 size={15} aria-hidden="true" />}
              danger
              description="Permanently delete this project and all of its expenses and contract cost records?"
              onConfirm={() => save({ kind: "delete_project" })}
            />
          </div>
        )}
      </header>
      <GmeaSummaryCards project={project} />
      <nav
        aria-label="Project sections"
        className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-muted p-1"
      >
        {tabs.map(({ label }) => (
          <button
            key={label}
            aria-current={tab === label ? "page" : undefined}
            onClick={() => setTab(label)}
            className={
              "flex min-h-9 max-sm:min-h-11 items-center whitespace-nowrap rounded-md px-3 text-sm font-medium focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring " +
              (tab === label
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground")
            }
          >
            <span className="inline-flex items-center gap-2">{label}</span>
          </button>
        ))}
      </nav>
      <div className={tab === "Contract Cost Summary" ? "grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_350px]" : "block"}>
        <div className="min-w-0 rounded-xl border bg-card p-5 shadow-[0_12px_34px_rgba(15,23,42,.055)] sm:p-7">
          {tab === "Expenses" && (
            <GmeaExpensesSection project={project} expenseOptions={expenseOptions} canEdit={canEdit} />
          )}
          {tab === "Payment Schedule" && <GmeaCollectionsSection project={project} canEdit={canEdit} />}
          {tab === "Contract Cost Summary" && <GmeaProfitSection project={project} canEdit={canEdit} />}
        </div>
        {tab === "Contract Cost Summary" && <GmeaProjectSidebar project={project} canEdit={canEdit} onEdit={() => setEdit(true)} />}
      </div>
      {edit && (
        <GmeaProjectForm project={project} onClose={() => setEdit(false)} />
      )}
    </div>
  );
}
