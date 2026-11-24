"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { markNotificationsReadAction } from "@/actions/notifications";
import { Button } from "@/components/ui/button";
import { ResponsiveSheet } from "@/components/app/ResponsiveSheet";
import { useRunAction } from "@/components/app/useRunAction";
import { getBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { useLiveFeed } from "@/features/notifications/hooks/useLiveFeed";
import { useRefreshSoon, useUnlockAudioOnTap } from "@/features/notifications/hooks/useRefreshSoon";
import { playChime, unlockAudio, vibrate } from "@/features/notifications/utils/alert";
import { showToast, type FeedItem } from "@/features/notifications/utils/format";
import { NotificationItems } from "@/features/notifications/components/NotificationItems";
import { AlertSettings } from "@/features/notifications/components/AlertSettings";
import { LiveStatus } from "@/features/notifications/components/LiveStatus";

type Row = { id: string; title: string; body: string | null; tone: string; href: string | null; created_at: string; read_at: string | null };
const COLUMNS = "id, title, body, tone, href, created_at, read_at";
const toItem = (row: Row): FeedItem => ({ id: row.id, title: row.title, body: row.body, tone: row.tone, href: row.href, createdAt: row.created_at, unread: !row.read_at });

/** Signed-in staff: live toast + chime + vibration, unread count, and the last 50 notifications. */
export function NotificationBell({ userId }: { userId: string }) {
  const router = useRouter();
  const refreshSoon = useRefreshSoon();
  const [items, setItems] = useState<FeedItem[]>([]);
  const [open, setOpen] = useState(false);
  const { pending, run } = useRunAction();
  useUnlockAudioOnTap(unlockAudio);

  useEffect(() => {
    getBrowserClient().from("notifications").select(COLUMNS).order("created_at", { ascending: false }).limit(50)
      .then(({ data }) => setItems(((data ?? []) as Row[]).map(toItem)));
  }, [userId]);

  const fetchSince = useCallback(async (since: string) => {
    const { data } = await getBrowserClient().from("notifications").select(COLUMNS).gt("created_at", since)
      .order("created_at", { ascending: false }).limit(50);
    return ((data ?? []) as Row[]).reverse();
  }, []);

  const status = useLiveFeed<Row>({
    channel: `notifications:${userId}`,
    needsSession: true,
    table: "notifications",
    filter: `recipient_user=eq.${userId}`,
    fetchSince,
    onRows: (rows) => {
      const fresh = rows.map(toItem).reverse();
      setItems((current) => [...fresh, ...current.filter((item) => !fresh.some((f) => f.id === item.id))].slice(0, 50));
      fresh.slice(0, 3).forEach((item) => showToast(item, (href) => router.push(href)));
      playChime();
      vibrate();
      refreshSoon();
    },
  });

  const unread = items.filter((item) => item.unread).length;

  function openItem(item: FeedItem) {
    if (item.unread) {
      setItems((current) => current.map((i) => (i.id === item.id ? { ...i, unread: false } : i)));
      void markNotificationsReadAction({ ids: [item.id] });
    }
    setOpen(false);
    if (item.href) router.push(item.href);
  }

  function markAll() {
    run(() => markNotificationsReadAction({ ids: null }), {
      onSuccess: () => setItems((current) => current.map((item) => ({ ...item, unread: false }))),
    });
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        className="relative flex size-11 shrink-0 items-center justify-center rounded-lg text-white hover:bg-sidebar-accent/60 focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none">
        <Bell aria-hidden className="size-5" />
        {unread ? (
          <span aria-hidden className={cn("absolute top-1 right-1 flex min-w-5 items-center justify-center rounded-full bg-attention px-1 text-[11px] font-bold text-attention-foreground tabular-nums")}>
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </button>
      {open ? (
        <ResponsiveSheet title="Notifications" description={<span className="flex flex-wrap items-center gap-x-3">{unread ? `${unread} unread` : "You're all caught up."} <LiveStatus status={status} /></span>} onClose={() => setOpen(false)}
          footer={<AlertSettings />}>
          {unread ? (
            <div className="mb-3 flex justify-end">
              <Button variant="ghost" size="sm" className="h-9" loading={pending} onClick={markAll}>Mark all as read</Button>
            </div>
          ) : null}
          <NotificationItems items={items} onOpen={openItem} />
        </ResponsiveSheet>
      ) : null}
    </>
  );
}
