import type { ReactNode } from "react";
import { AlertTriangle, CircleCheck, Info, OctagonAlert } from "lucide-react";
import { BrandGrid } from "@/components/app/BrandGrid";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 pb-1">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
        {description ? <div className="mt-1 text-sm text-muted-foreground">{description}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** Section heading with an optional count, used for queues and lists. */
export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <h2 className="text-base font-semibold">{children}</h2>
      {aside}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed bg-card px-6 py-10 text-center">
      <BrandGrid className="size-10 text-primary/40" />
      <div>
        <p className="font-medium">{title}</p>
        {children ? <div className="mt-1 text-sm text-muted-foreground">{children}</div> : null}
      </div>
    </div>
  );
}

const NOTICE = {
  info: { className: "border-info/20 bg-info-soft text-info", Icon: Info },
  success: { className: "border-success/20 bg-success-soft text-success", Icon: CircleCheck },
  // Cautions use the teal info colours with a triangle icon (owner, 2026-12-07, D-053).
  warning: { className: "border-info/20 bg-info-soft text-info", Icon: AlertTriangle },
  danger: { className: "border-danger/20 bg-danger-soft text-danger", Icon: OctagonAlert },
} as const;

export function Notice({ tone = "info", children }: { tone?: keyof typeof NOTICE; children: ReactNode }) {
  const { className, Icon } = NOTICE[tone];
  return (
    <div role={tone === "danger" ? "alert" : undefined} className={`flex gap-2 rounded-lg border px-3 py-2 text-sm ${className}`}>
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function Stat({
  label, value, hint, emphasis,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  /** Highlights the card in amber when it counts something waiting for action. */
  emphasis?: boolean;
}) {
  return (
    <div className={`@container min-w-0 rounded-xl border bg-card p-4 shadow-xs ${emphasis ? "border-attention/60 ring-1 ring-attention/30" : ""}`}>
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</p>
      <p className="mt-1.5 text-base font-semibold tracking-tight whitespace-nowrap tabular-nums @[11rem]:text-lg @[14rem]:text-xl">{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
