"use client";
import { useState } from "react";
import useSWR from "swr";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, CalendarDays, ChartPie, CheckCircle2, MapPin, Pencil, ReceiptText, RotateCcw, Trash2, UserRound } from "lucide-react-gmea";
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
        className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-teal-700"
      >
        <ArrowLeft size={16} />
        GMEA projects
      </Link>
      <header className="relative isolate flex min-h-[230px] flex-wrap items-center justify-between gap-6 overflow-hidden rounded-[22px] bg-brand-800 p-6 text-white shadow-[0_20px_55px_rgba(7,83,80,0.16)] sm:p-8">
        <Image src="/gmea-portfolio-architecture.png" alt="" fill priority sizes="(min-width:1024px) calc(100vw - 320px), 100vw" className="-z-20 object-cover object-right" />
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(3,79,76,.98)_0%,rgba(3,91,87,.9)_42%,rgba(3,79,76,.48)_78%,rgba(3,68,65,.62)_100%)]" />
        <div className="min-w-0 flex-1 basis-72">
          <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-white/70">
            GMEA Marketing Corporation
          </p>
          <div className="mt-3">
            <GmeaProjectStatusBadge status={project.status} inverse />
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
          <h1 className="mt-3 wrap-break-word text-3xl font-semibold tracking-tight sm:text-4xl">{project.name}</h1>
          <p className="mt-4 flex items-center gap-2 text-sm text-white/80">
            <MapPin size={14} className="shrink-0" aria-hidden="true" />
            {project.location}
          </p>
          <p className="mt-2 flex items-center gap-2 text-sm text-white/80">
            <UserRound size={14} aria-hidden="true" />
            {project.client || "Client not set"}
          </p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2 rounded-2xl border border-white/20 bg-white/10 p-2 text-slate-900 shadow-inner backdrop-blur-xl">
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
        className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white p-1.5"
      >
        {tabs.map(({ label, icon: Icon }) => (
          <button
            key={label}
            aria-current={tab === label ? "page" : undefined}
            onClick={() => setTab(label)}
            className={
              "whitespace-nowrap rounded-xl px-5 py-2.5 text-sm font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-teal-700 " +
              (tab === label
                ? "bg-brand-700 text-white shadow-xs"
                : "text-slate-500 hover:bg-slate-50 hover:text-slate-900")
            }
          >
            <span className="inline-flex items-center gap-2"><Icon size={15} aria-hidden="true" />{label}</span>
          </button>
        ))}
      </nav>
      <div className={tab === "Contract Cost Summary" ? "grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_350px]" : "block"}>
        <div className="min-w-0 rounded-[20px] border border-slate-200/80 bg-white p-5 shadow-[0_12px_34px_rgba(15,23,42,.055)] sm:p-7">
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
