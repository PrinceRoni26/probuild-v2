import type { ReactNode } from "react";
import { SkeletonBlock as Block } from "@/features/gmea-legacy/components/LoadingSkeleton";

/** Loading header for GMEA pages: same shape as the plain page header (title, description, actions), D-086. */
export default function CeoPageHeroSkeleton({
  action = "status",
  actions,
  titleWidth = "w-56",
  descriptionLines = 1,
}: {
  action?: "status" | "button" | "none";
  actions?: ReactNode;
  titleWidth?: string;
  descriptionLines?: number;
  variant?: "dashboard" | "workspace";
}) {
  return (
    <header role="status" aria-busy="true" aria-label="Loading content" className="flex flex-wrap items-end justify-between gap-3 pb-1">
      <div className="grid min-w-0 flex-1 gap-2">
        <Block className={`h-7 ${titleWidth}`} />
        {Array.from({ length: descriptionLines }, (_, line) => (
          <Block key={line} className="h-4 w-full max-w-sm" />
        ))}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div>
        : action === "button" ? <Block className="h-9 w-32" /> : null}
    </header>
  );
}
