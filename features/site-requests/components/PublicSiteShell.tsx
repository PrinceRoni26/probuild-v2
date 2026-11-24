"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ClipboardList, PackagePlus } from "lucide-react";
import { NativeSelect } from "@/components/app/FormField";
import { LinkPendingBar } from "@/components/app/LinkPendingBar";
import { Notice } from "@/components/app/PageHeader";
import { cn } from "@/lib/utils";
import { readMine, readSender, saveSender } from "@/features/site-requests/utils/shrinkPhoto";
import { PublicPlanList } from "@/features/site-requests/components/PublicPlanList";
import { PublicTracker } from "@/features/site-requests/components/PublicTracker";
import { PublicRequestSheet, type SheetMode } from "@/features/site-requests/components/PublicRequestSheet";
import type { Sender } from "@/features/site-requests/components/SenderFields";
import type { PublicPlanLine, PublicProject, TrackerItem } from "@/features/site-requests/types";

export type Tab = "plan" | "status";

export function PublicSiteShell({
  projects, projectId, tab, plan, tracker, today,
}: {
  projects: PublicProject[];
  projectId: string | null;
  tab: Tab;
  plan: PublicPlanLine[];
  tracker: TrackerItem[];
  today: string;
}) {
  const router = useRouter();
  const [sender, setSender] = useState<Sender>({ name: "", phone: "" });
  const [mine, setMine] = useState<number[]>([]);
  const [sheet, setSheet] = useState<SheetMode | null>(null);
  const href = (id: string | null, nextTab: Tab) => `/request?${new URLSearchParams({ ...(id ? { project: id } : {}), tab: nextTab })}`;

  // Restore who is sending and the last project on this phone.
  useEffect(() => {
    const saved = readSender();
    /* eslint-disable react-hooks/set-state-in-effect -- one-time restore from device storage */
    setSender({ name: saved.name, phone: saved.phone });
    setMine(readMine());
    /* eslint-enable react-hooks/set-state-in-effect */
    if (!projectId && projects.some((project) => project.id === saved.projectId)) router.replace(href(saved.projectId, tab));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function rememberSender(next: Sender) {
    setSender(next);
    saveSender({ ...next, projectId: projectId ?? "" });
  }

  function chooseProject(id: string) {
    saveSender({ ...sender, projectId: id });
    router.push(href(id, tab));
  }

  const openCount = tracker.filter((item) => item.state === "active" || item.state === "returned").length;
  const fixCount = tracker.filter((item) => item.canEdit).length;

  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5 rounded-xl border bg-card p-4 shadow-xs">
        <label htmlFor="public-project" className="text-sm font-medium">Project</label>
        <NativeSelect id="public-project" className="h-11 text-base" value={projectId ?? ""} onChange={(event) => chooseProject(event.target.value)}>
          <option value="" disabled>Choose your site</option>
          {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
        </NativeSelect>
      </div>

      {projects.length === 0 ? <Notice tone="warning">No project is active right now. Contact your site engineer.</Notice> : null}

      {projectId ? (
        <>
          <nav aria-label="Site sections" className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
            {([["plan", "Material plan", PackagePlus], ["status", "Status tracker", ClipboardList]] as const).map(([key, label, Icon]) => (
              <Link key={key} href={href(projectId, key)} aria-current={tab === key ? "page" : undefined} scroll={false}
                className={cn("relative flex min-h-11 items-center justify-center gap-2 rounded-lg px-2 text-sm font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  tab === key ? "bg-card text-brand-deep shadow-xs" : "text-muted-foreground hover:text-foreground")}>
                <Icon aria-hidden className="size-4" />
                {label}
                {key === "status" && (fixCount || openCount) ? (
                  <span className={cn("rounded-full px-1.5 text-xs tabular-nums", fixCount ? "bg-danger-soft text-danger" : "bg-muted text-foreground")}
                    aria-label={fixCount ? `${fixCount} to fix` : `${openCount} open`}>
                    {fixCount || openCount}
                  </span>
                ) : null}
                {tab !== key ? <LinkPendingBar /> : null}
              </Link>
            ))}
          </nav>

          {tab === "plan" ? (
            <PublicPlanList lines={plan} onRequest={(line) => setSheet({ kind: "new", line })} />
          ) : (
            <PublicTracker items={tracker} mine={mine} sender={sender} onSenderChange={rememberSender}
              onEdit={(item) => setSheet({ kind: "edit", item })} />
          )}
        </>
      ) : null}

      {sheet && projectId ? (
        <PublicRequestSheet mode={sheet} projectId={projectId} today={today} sender={sender} onSenderChange={rememberSender}
          onClose={() => setSheet(null)}
          onSent={(requestNo) => {
            if (requestNo) setMine((current) => [requestNo, ...current]);
            setSheet(null);
          }} />
      ) : null}
    </div>
  );
}
