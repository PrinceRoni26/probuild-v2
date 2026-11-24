"use client";

import { useEffect, useRef, useState } from "react";
import { getBrowserClient } from "@/lib/supabase/client";

type Row = { id: string; created_at: string };

/** Live = WebSocket joined; polling = checking every 15 s; offline = no network or not signed in. */
export type FeedStatus = "connecting" | "live" | "polling" | "offline";

const POLL_MS = 15_000;      // fallback when the WebSocket is refused or drops
const SAFETY_MS = 30_000;    // safety net even when "live": iOS can kill sockets silently

/**
 * Live inserts on one table (D-038 hybrid, hardened for iPhone in D-039):
 * - Realtime first, with the signed-in token set explicitly before joining.
 * - A light check every 30 s even while live, and every 15 s if the socket is refused/dropped.
 * - Catch-up on every return to the page (visibilitychange, pageshow, focus, online), which
 *   is how iOS resumes a page.
 * - "Since" comes from the newest row the server has given us, not the phone's clock.
 */
export function useLiveFeed<T extends Row>({
  channel, table, filter, fetchSince, onRows, enabled = true, needsSession = false,
}: {
  channel: string;
  table: "notifications" | "public_site_events";
  filter: string;
  fetchSince: (sinceIso: string) => Promise<T[]>;
  onRows: (rows: T[]) => void;
  enabled?: boolean;
  /** Staff feeds: Realtime must carry the user's token or RLS hides every row. */
  needsSession?: boolean;
}): FeedStatus {
  const [status, setStatus] = useState<FeedStatus>("connecting");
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
    // Start from the epoch: the silent first check returns the newest rows, so "since" then
    // follows the server clock (a phone with a wrong clock would otherwise miss updates).
    let since = "1970-01-01T00:00:00.000Z";
    let joined = false;
    let closed = false;
    let busy = false;
    let timer: ReturnType<typeof setInterval> | null = null;
    let live: ReturnType<typeof supabase.channel> | null = null;

    const deliver = (rows: T[], silent = false) => {
      const fresh = rows.filter((row) => !seen.has(row.id));
      fresh.forEach((row) => seen.add(row.id));
      const newest = rows.map((row) => row.created_at).sort().at(-1);
      if (newest && newest > since) since = newest;
      if (fresh.length && !closed && !silent) onRowsRef.current(fresh);
    };

    const catchUp = async (silent = false) => {
      if (closed || busy || document.visibilityState === "hidden") return;
      busy = true;
      try {
        deliver(await fetchRef.current(since), silent);
      } catch {
        if (!navigator.onLine) setStatus("offline");
      } finally {
        busy = false;
      }
    };

    const schedule = () => {
      if (timer) clearInterval(timer);
      timer = setInterval(() => void catchUp(), joined ? SAFETY_MS : POLL_MS);
    };

    const subscribe = async () => {
      if (closed) return;
      if (needsSession) {
        const { data } = await supabase.auth.getSession();
        if (!data.session) {
          setStatus("offline");
          return;
        }
        await supabase.realtime.setAuth(data.session.access_token);
      }
      if (live) await supabase.removeChannel(live);
      live = supabase
        .channel(`${channel}:${Math.random().toString(36).slice(2, 8)}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table, filter }, (payload) => deliver([payload.new as T]))
        .subscribe((state) => {
          if (closed) return;
          if (state === "SUBSCRIBED") {
            joined = true;
            setStatus("live");
            schedule();
            void catchUp();
          } else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT" || state === "CLOSED") {
            joined = false;
            setStatus(navigator.onLine ? "polling" : "offline");
            schedule();
          }
        });
    };

    // Seed with what already exists (no toasts), then go live.
    void (async () => {
      await catchUp(true);
      await subscribe();
      schedule();
    })();

    const resume = () => {
      if (document.visibilityState === "hidden") return;
      void catchUp();
      // iOS may have killed the socket while the page was frozen: rejoin if not live.
      if (!joined || !supabase.realtime.isConnected()) void subscribe();
    };
    const { data: auth } = supabase.auth.onAuthStateChange((event, session) => {
      if (session?.access_token) void supabase.realtime.setAuth(session.access_token);
      if (event === "TOKEN_REFRESHED" || event === "SIGNED_IN") resume();
    });

    document.addEventListener("visibilitychange", resume);
    window.addEventListener("pageshow", resume);
    window.addEventListener("focus", resume);
    window.addEventListener("online", resume);
    return () => {
      closed = true;
      if (timer) clearInterval(timer);
      auth.subscription.unsubscribe();
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("pageshow", resume);
      window.removeEventListener("focus", resume);
      window.removeEventListener("online", resume);
      if (live) void supabase.removeChannel(live);
    };
  }, [channel, table, filter, enabled, needsSession]);

  return status;
}
