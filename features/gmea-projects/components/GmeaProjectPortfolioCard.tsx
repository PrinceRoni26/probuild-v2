import Link from "next/link";
import { LuArrowUpRight as ArrowUpRight } from "react-icons/lu";
import type { GmeaProject } from "@/features/gmea-projects/types";
import { formatMoney, projectSummary } from "@/features/gmea-projects/utils/gmeaCalculations";
import { projectContainerStyle } from "@/features/gmea-projects/utils/projectAppearance";
import GmeaProjectActionsMenu from "@/features/gmea-projects/components/GmeaProjectActionsMenu";
import GmeaProjectStatusBadge from "@/features/gmea-projects/components/GmeaProjectStatusBadge";

export default function GmeaProjectPortfolioCard({
  project,
  canEdit,
  onDetails,
}: {
  project: GmeaProject;
  canEdit: boolean;
  onDetails: () => void;
}) {
  const summary = projectSummary(project);
  const hasNewExpense = !canEdit && project.expenses.some((expense) => expense.is_new);

  return (
    <article style={projectContainerStyle(project)} className="group relative isolate flex min-w-0 flex-col overflow-hidden rounded-[16px] border bg-white shadow-workspace transition-shadow duration-200 ">
      <div className="flex-1 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="min-w-0">
              <h2 className="truncate text-[16px] font-bold leading-5 tracking-[-0.02em] text-slate-950">{project.title}</h2>
              <p className="mt-0.5 truncate text-[11px] text-slate-500">{project.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <GmeaProjectStatusBadge status={project.status} />
            {hasNewExpense && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e8faf4] px-3 py-1 text-[11px] font-semibold text-[#08775f]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#0b9f7d]" />
                New expense
              </span>
            )}
            {canEdit && <GmeaProjectActionsMenu project={project} onDetails={onDetails} />}
          </div>
        </div>

        <div className="mt-3 grid gap-1.5 text-[13px] text-slate-500 sm:grid-cols-2">
          <p className="flex items-center gap-2"><span className="truncate">{project.client || "Client not set"}</span></p>
          <p className="flex items-center gap-2"><span className="truncate">{project.location}</span></p>
        </div>

        <div className="mt-4 grid grid-cols-2 border-t border-slate-100 pt-3.5">
          <div className="min-w-0 border-r border-slate-100 pr-4">
            <p className="text-[12px] text-slate-500">Contract amount</p>
            <p className="mt-1 truncate text-[18px] font-semibold -tracking-wide text-slate-950 tabular-nums">{formatMoney(summary.contract)}</p>
          </div>
          <div className="min-w-0 pl-4">
            <p className="text-[12px] text-slate-500">Expenses</p>
            <p className="mt-1 truncate text-[16px] font-semibold text-slate-900 tabular-nums">{formatMoney(summary.expenses)}</p>
          </div>
        </div>
      </div>

      <footer className="flex items-center justify-between border-t border-slate-100 bg-slate-50/45 px-5 py-3">
        <Link aria-label={`Open project: ${project.title}`} className="inline-flex items-center gap-2 text-[13px] font-bold text-[#08746f] after:absolute after:inset-0 after:z-10 after:rounded-[16px] after:content-[''] focus-visible:outline-hidden focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-teal-700" href={`/gmea-projects/${project.id}`}>
          Open project <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
        {!canEdit && <button type="button" className="relative z-20 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-medium text-slate-600 transition hover:border-slate-300 hover:text-slate-950 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-teal-700" onClick={onDetails}>Details</button>}
      </footer>
    </article>
  );
}
