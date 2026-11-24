import { cn } from "@/lib/utils";
import type { FeedStatus } from "@/features/notifications/hooks/useLiveFeed";

const TEXT: Record<FeedStatus, string> = {
  connecting: "Connecting…",
  live: "Live",
  polling: "Checking every 15 s",
  offline: "Offline — reload to reconnect",
};

/** Small dot + label so anyone can tell on their phone whether updates are live. */
export function LiveStatus({ status }: { status: FeedStatus }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
      <span aria-hidden className={cn("size-2 rounded-full",
        status === "live" ? "bg-success" : status === "polling" ? "bg-warning" : status === "offline" ? "bg-danger" : "bg-muted-foreground motion-safe:animate-pulse")} />
      {TEXT[status]}
    </span>
  );
}
