"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ClipboardList, PackageSearch, UserRound } from "lucide-react";
import { NativeSelect } from "@/components/app/FormField";
import { Notice } from "@/components/app/PageHeader";
import { cn } from "@/lib/utils";
import { readMine, readSender, rememberProject, saveSender } from "@/features/site-requests/utils/deviceStore";
import { PublicPlanList } from "@/features/site-requests/components/PublicPlanList";
import { PublicTracker } from "@/features/site-requests/components/PublicTracker";
import { PublicListSkeleton } from "@/features/site-requests/components/PublicListSkeleton";
import { PublicRequestSheet, type SheetMode } from "@/features/site-requests/components/PublicRequestSheet";
import { SiteNotifications } from "@/features/notifications/components/SiteNotifications";
import { SenderOnboarding, senderReady, type Sender } from "@/features/site-requests/components/SenderOnboarding";
import type { PublicPlanLine, PublicProject, Suggestion, TrackerItem } from "@/features/site-requests/types";

export type Tab = "plan" | "status";

export function PublicSiteShell({
  projects, projectId, initialTab, plan, tracker, suggestions, today,
}: {
  projects: PublicProject[]; projectId: string | null; initialTab: Tab;
  plan: PublicPlanLine[]; tracker: TrackerItem[]; suggestions: Suggestion[]; today: string;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [sender, setSender] = useState<Sender>({ name: "", phone: "" });
  const [ready, setReady] = useState(false);
  const [onboarding, setOnboarding] = useState(false);
  const [mine, setMine] = useState<number[]>([]);
  const [sheet, setSheet] = useState<SheetMode | null>(null);
  const [loading, startLoading] = useTransition();
  const url = (id: string | null, nextTab: Tab) => `/request?${new URLSearchParams({ ...(id ? { project: id } : {}), tab: nextTab })}`;

  // Restore this phone's details; ask once if they are missing.
  useEffect(() => {
    const saved = readSender();
    /* eslint-disable react-hooks/set-state-in-effect -- one-time restore from device storage */
    setSender({ name: saved.name, phone: saved.phone });
    setMine(readMine());
    setReady(true);
    if (!senderReady(saved)) setOnboarding(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    if (projectId) rememberProject(projectId);
    else if (projects.some((p) => p.id === saved.projectId)) {
      rememberProject(saved.projectId);
      startLoading(() => router.replace(url(saved.projectId, initialTab)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Quiet background refresh (like SWR): every 20 s while visible and whenever the page comes
  // back into view. Live events (SiteNotifications) refresh sooner.
  useEffect(() => {
    if (!projectId) return;
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = setInterval(refresh, 20_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [projectId, router]);

  function switchTab(next: Tab) {
    setTab(next);
    // Both lists are already loaded, so switching is instant; keep the URL shareable.
    window.history.replaceState(null, "", url(projectId, next));
  }

  function chooseProject(id: string) {
    saveSender({ ...sender, projectId: id });
    rememberProject(id);
    startLoading(() => router.push(url(id, tab), { scroll: false }));
  }

  function saveDetails(next: Sender) {
    setSender(next);
    saveSender({ ...next, projectId: projectId ?? "" });
    setOnboarding(false);
  }

  const fixCount = tracker.filter((item) => item.state === "returned").length;
  const tabs = [
    { key: "plan" as const, label: "Materials", Icon: PackageSearch, badge: 0 },
    { key: "status" as const, label: "Status", Icon: ClipboardList, badge: fixCount },
  ];

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 rounded-xl border bg-card p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="flex min-w-0 items-center gap-2">
            <UserRound aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <span className="truncate">{ready && sender.name ? <>Hi, <strong>{sender.name}</strong></> : "Welcome"}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1">
            <button type="button" onClick={() => setOnboarding(true)}
              className="min-h-9 max-sm:min-h-11 rounded-md px-2 font-medium text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
              {ready && sender.name ? "Change" : "Add my details"}
            </button>
            {ready && projectId ? <SiteNotifications projectId={projectId} mine={mine} phone={sender.phone} /> : null}
          </span>
        </div>
        <label htmlFor="public-project" className="sr-only">Project</label>
        <NativeSelect id="public-project" className="h-12 text-base" value={projectId ?? ""} onChange={(e) => chooseProject(e.target.value)}>
          <option value="" disabled>Choose your site</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </NativeSelect>
      </div>

      {projects.length === 0 ? <Notice tone="warning">No project is active right now. Contact your site engineer.</Notice> : null}

      {projectId || loading ? (
        <>
          <div role="tablist" aria-label="Site sections" className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
            {tabs.map(({ key, label, Icon, badge }) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => switchTab(key)}
                className={cn("flex min-h-11 items-center justify-center gap-2 rounded-lg px-2 text-sm font-semibold transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  tab === key ? "bg-card text-brand-deep shadow-xs" : "text-muted-foreground hover:text-foreground")}>
                <Icon aria-hidden className="size-4" /> {label}
                {badge ? <span className="rounded-full bg-danger px-1.5 text-xs text-white tabular-nums" aria-label={`${badge} need fixing`}>{badge}</span> : null}
              </button>
            ))}
          </div>

          <div role="tabpanel" className="motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-200" key={`${tab}-${projectId}`}>
            {loading || !projectId ? <PublicListSkeleton /> : tab === "plan" ? (
              <PublicPlanList lines={plan} suggestions={suggestions} onPick={(pick) => setSheet({ kind: "new", pick })} />
            ) : (
              <PublicTracker items={tracker} sender={sender} onNeedSender={() => setOnboarding(true)}
                onEdit={(item) => setSheet({ kind: "edit", item })} />
            )}
          </div>
        </>
      ) : null}

      {sheet && projectId && !onboarding ? (
        <PublicRequestSheet mode={sheet} projectId={projectId} today={today} sender={sender}
          onChangeSender={() => setOnboarding(true)} onClose={() => setSheet(null)}
          onSent={(requestNo) => {
            if (requestNo) setMine((current) => [requestNo, ...current]);
            setSheet(null);
          }} />
      ) : null}
      {onboarding ? <SenderOnboarding initial={sender} onSave={saveDetails} onClose={() => setOnboarding(false)} /> : null}
    </div>
  );
}
