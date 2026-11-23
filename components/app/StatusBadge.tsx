export type BadgeTone = "neutral" | "info" | "warning" | "success" | "danger" | "muted";

// Theme status tokens (app/globals.css); every pair meets 4.5:1 contrast.
const TONES: Record<BadgeTone, string> = {
  neutral: "bg-secondary text-secondary-foreground",
  info: "bg-info-soft text-info",
  warning: "bg-warning-soft text-warning",
  success: "bg-success-soft text-success",
  danger: "bg-danger-soft text-danger",
  muted: "bg-muted text-muted-foreground",
};

const DOTS: Record<BadgeTone, string> = {
  neutral: "bg-secondary-foreground",
  info: "bg-info",
  warning: "bg-warning",
  success: "bg-success",
  danger: "bg-danger",
  muted: "bg-muted-foreground",
};

/** Status pill. The dot plus label means status never relies on color alone. */
export function StatusBadge({ label, tone }: { label: string; tone: BadgeTone }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${TONES[tone]}`}>
      <span aria-hidden className={`size-1.5 rounded-full ${DOTS[tone]}`} />
      {label}
    </span>
  );
}

/** Amber count bubble for "needs your action" (sidebar, section headings). */
export function AttentionCount({ count, label }: { count: number; label?: string }) {
  if (count <= 0) return null;
  return (
    <span
      className="inline-flex min-w-5 items-center justify-center rounded-full bg-attention px-1.5 text-xs font-semibold text-attention-foreground tabular-nums"
      aria-label={label ?? `${count} waiting`}
    >
      {count}
    </span>
  );
}
