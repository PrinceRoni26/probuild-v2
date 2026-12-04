import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { STAGES, type TrackerItem } from "@/features/site-requests/types";

/** With CEO → Approved → Ordered → On the way → Delivered. Text labels, not color alone. */
export function StageTimeline({ item }: { item: TrackerItem }) {
  const stopped = item.state === "cancelled" || item.state === "returned";
  return (
    <ol aria-label="Progress" className="grid grid-cols-5 gap-1">
      {STAGES.map((stage, index) => {
        const done = !stopped && (index < item.step || (index === item.step && item.state === "done"));
        const current = !stopped && index === item.step && item.state !== "done";
        return (
          <li key={stage} aria-current={current ? "step" : undefined} className="grid justify-items-center gap-1 text-center">
            <span className={cn("flex h-1.5 w-full rounded-full", done ? "bg-brand-deep" : current ? "bg-primary/50" : "bg-border")} />
            <span className={cn("flex items-center gap-0.5 text-[11px] leading-tight sm:text-xs",
              done ? "font-medium text-foreground" : current ? "font-semibold text-primary" : "text-muted-foreground")}>
              {done ? <Check aria-hidden className="size-3" /> : null}
              {stage}
              <span className="sr-only">{done ? " (done)" : current ? " (current)" : ""}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
