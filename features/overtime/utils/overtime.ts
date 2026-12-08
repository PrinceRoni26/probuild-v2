import type { BadgeTone } from "@/components/app/StatusBadge";
import { OVERTIME_ROLES, type AppRole } from "@/lib/auth/routeAccess";
import type { Database } from "@/types/database";

export type OvertimeRow = Database["public"]["Tables"]["overtime_requests"]["Row"];
export type OvertimeStatus = "submitted" | "approved" | "returned" | "cancelled";

/** Everyone files overtime except the CEO (who approves it) and the admin (D-092). */
export const OVERTIME_FILERS = OVERTIME_ROLES;

/** Who sees every request: the CEO decides; Accounting and payroll keep the record. */
export const OVERTIME_VIEWERS = ["ceo", "accounting", "payroll_manager"] as const satisfies readonly AppRole[];

export const OVERTIME_STATUS: Record<OvertimeStatus, { label: string; tone: BadgeTone }> = {
  submitted: { label: "With CEO", tone: "info" },
  approved: { label: "Approved", tone: "success" },
  returned: { label: "Returned", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "muted" },
};

/** Hours between two "HH:MM" times; an end before the start runs past midnight. Same rule as the RPC. */
export function overtimeHours(start: string, end: string): number | null {
  const toMinutes = (value: string) => {
    const match = /^(\d{2}):(\d{2})/.exec(value);
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
  };
  const a = toMinutes(start);
  const b = toMinutes(end);
  if (a === null || b === null || a === b) return null;
  return Math.round((((b - a + 1440) % 1440) / 60) * 100) / 100;
}

/** "17:00" -> "5:00 PM". */
export function timeLabel(value: string) {
  const [h, m] = value.slice(0, 5).split(":").map(Number);
  const hour = h % 12 || 12;
  return `${hour}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export const hoursLabel = (hours: number) => `${Number(hours).toLocaleString("en-PH", { maximumFractionDigits: 2 })} h`;
