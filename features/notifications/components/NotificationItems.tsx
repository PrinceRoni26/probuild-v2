"use client";

import { BellOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { timeAgo, type FeedItem } from "@/features/notifications/utils/format";

const DOT: Record<string, string> = {
  success: "bg-success", danger: "bg-danger", warning: "bg-warning", info: "bg-info", muted: "bg-muted-foreground",
};

export function NotificationItems({ items, onOpen }: { items: FeedItem[]; onOpen: (item: FeedItem) => void }) {
  if (items.length === 0) {
    return (
      <div className="grid justify-items-center gap-2 py-10 text-center text-sm text-muted-foreground">
        <BellOff aria-hidden className="size-8" />
        No notifications yet. New updates show up here instantly.
      </div>
    );
  }
  return (
    <ul className="-mx-5 divide-y">
      {items.map((item) => (
        <li key={item.id}>
          <button type="button" onClick={() => onOpen(item)}
            className={cn("flex w-full gap-3 px-5 py-3 text-left transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset",
              item.unread && "bg-brand-soft/60")}>
            <span aria-hidden className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", DOT[item.tone] ?? DOT.info)} />
            <span className="min-w-0 flex-1">
              <span className={cn("block text-sm", item.unread ? "font-semibold" : "font-medium")}>{item.title}</span>
              {item.body ? <span className="block text-sm text-muted-foreground">{item.body}</span> : null}
              <span className="mt-0.5 block text-xs text-muted-foreground">{timeAgo(item.createdAt)}</span>
            </span>
            {item.unread ? <span className="sr-only">Unread</span> : null}
          </button>
        </li>
      ))}
    </ul>
  );
}
