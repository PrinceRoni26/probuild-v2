"use client";

import { useEffect, useRef } from "react";
import { getBrowserClient } from "@/lib/supabase/client";

type Row = { id: string; created_at: string };

const POLL_MS = 20_000;

/**
 * Live inserts on one table (D-038 hybrid): Supabase Realtime first; if the channel is
 * refused (free plan: 200 open pages) or drops, it checks every 20 s instead, only while
 * the page is visible. It also catches up whenever the page becomes visible again.
 */
export function useLiveFeed<T extends Row>({
  channel, table, filter, fetchSince, onRows, enabled = true,
}: {
  channel: string;
  table: "notifications" | "public_site_events";
  filter: string;
  fetchSince: (sinceIso: string) => Promise<T[]>;
  onRows: (rows: T[]) => void;
  enabled?: boolean;
}) {
  const onRowsRef = useRef(onRows);
  const fetchRef = useRef(fetchSince);
  useEffect(() => {
    onRowsRef.current = onRows;
    fetchRef.current = fetchSince;
  });

  useEffect(() => {
    if (!enabled) return;
    const supabase = getBrowserClient();
    const seen = new Set<string>();
    let since = new Date().toISOString();
    let poll: ReturnType<typeof setInterval> | null = null;
    let closed = false;

    const deliver = (rows: T[]) => {
      const fresh = rows.filter((row) => !seen.has(row.id));
      fresh.forEach((row) => seen.add(row.id));
      if (!fresh.length || closed) return;
      since = fresh.map((row) => row.created_at).sort().at(-1) ?? since;
      onRowsRef.current(fresh);
    };
    const catchUp = () => {
      if (!document.hidden) fetchRef.current(since).then(deliver).catch(() => undefined);
    };
    const startPolling = () => {
      poll ??= setInterval(catchUp, POLL_MS);
    };
    const stopPolling = () => {
      if (poll) clearInterval(poll);
      poll = null;
    };

    const live = supabase
      .channel(channel)
      .on("postgres_changes", { event: "INSERT", schema: "public", table, filter }, (payload) => deliver([payload.new as T]))
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          stopPolling();
          catchUp();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          startPolling();
        }
      });

    document.addEventListener("visibilitychange", catchUp);
    return () => {
      closed = true;
      stopPolling();
      document.removeEventListener("visibilitychange", catchUp);
      void supabase.removeChannel(live);
    };
  }, [channel, table, filter, enabled]);
}
