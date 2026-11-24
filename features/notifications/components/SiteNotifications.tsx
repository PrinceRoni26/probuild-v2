"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Bell } from "lucide-react";
import { ResponsiveSheet } from "@/components/app/ResponsiveSheet";
import { getBrowserClient } from "@/lib/supabase/client";
import { useLiveFeed } from "@/features/notifications/hooks/useLiveFeed";
import { useRefreshSoon, useUnlockAudioOnTap } from "@/features/notifications/hooks/useRefreshSoon";
import { playChime, unlockAudio, vibrate } from "@/features/notifications/utils/alert";
import { showToast, type FeedItem } from "@/features/notifications/utils/format";
import { NotificationItems } from "@/features/notifications/components/NotificationItems";
import { AlertSettings } from "@/features/notifications/components/AlertSettings";
import { LiveStatus } from "@/features/notifications/components/LiveStatus";

type Event = { id: string; request_no: number; title: string; body: string | null; tone: string; created_at: string };
const COLUMNS = "id, request_no, title, body, tone, created_at";
const seenKey = (projectId: string) => `probuild.siteSeen.${projectId}`;

function readSeen(projectId: string) {
  try {
    return window.localStorage.getItem(seenKey(projectId)) ?? "";
  } catch {
    return "";
  }
}

/**
 * Public page (no login): any change on this site refreshes the plan and tracker live;
 * changes to requests sent from this phone also pop up, chime and vibrate (D-038).
 */
export function SiteNotifications({ projectId, mine, phone }: { projectId: string; mine: number[]; phone: string }) {
  const refreshSoon = useRefreshSoon();
  const [events, setEvents] = useState<Event[]>([]);
  const [seen, setSeen] = useState("");
  const [open, setOpen] = useState(false);
  const mineSet = useMemo(() => new Set(mine), [mine]);
  const href = `/request?project=${projectId}&tab=status`;
  useUnlockAudioOnTap(unlockAudio);

  useEffect(() => {
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- read device state once per project */
    setSeen(readSeen(projectId));
    if (mine.length === 0) return;
    getBrowserClient().from("public_site_events").select(COLUMNS).eq("project_id", projectId).in("request_no", mine.slice(0, 200))
      .order("created_at", { ascending: false }).limit(50)
      .then(({ data }) => setEvents((data ?? []) as Event[]));
  }, [projectId, mine]);

  const fetchSince = useCallback(async (since: string) => {
    const { data } = await getBrowserClient().from("public_site_events").select(COLUMNS)
      .eq("project_id", projectId).gt("created_at", since).order("created_at", { ascending: false }).limit(50);
    return ((data ?? []) as Event[]).reverse();
  }, [projectId]);

  const status = useLiveFeed<Event>({
    channel: `site-events:${projectId}`,
    table: "public_site_events",
    filter: `project_id=eq.${projectId}`,
    fetchSince,
    onRows: (rows) => {
      refreshSoon();
      const own = rows.filter((row) => mineSet.has(row.request_no)).reverse();
      if (!own.length) return;
      setEvents((current) => [...own, ...current].slice(0, 50));
      own.slice(0, 3).forEach((row) => showToast({ ...row, href }, () => setOpen(true)));
      playChime();
      vibrate();
    },
  });

  const items: FeedItem[] = events.map((e) => ({
    id: e.id, title: e.title, body: e.body, tone: e.tone, href, createdAt: e.created_at, unread: e.created_at > seen,
  }));
  const unread = items.filter((item) => item.unread).length;

  function close() {
    const latest = events[0]?.created_at ?? new Date().toISOString();
    try {
      window.localStorage.setItem(seenKey(projectId), latest);
    } catch {
      // Storage blocked: unread count resets on reload.
    }
    setSeen(latest);
    setOpen(false);
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={unread ? `Updates, ${unread} new` : "Updates"}
        className="relative flex size-11 shrink-0 items-center justify-center rounded-lg text-brand-deep hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
        <Bell aria-hidden className="size-5" />
        {unread ? (
          <span aria-hidden className="absolute top-1 right-1 flex min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[11px] font-bold text-white tabular-nums">
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </button>
      {open ? (
        <ResponsiveSheet title="Updates on your requests" description={<span className="flex flex-wrap items-center gap-x-3">Only requests sent from this phone. <LiveStatus status={status} /></span>} onClose={close}
          footer={<AlertSettings phone={phone} />}>
          <NotificationItems items={items} onOpen={close} />
        </ResponsiveSheet>
      ) : null}
    </>
  );
}
