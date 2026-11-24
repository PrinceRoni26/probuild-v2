"use client";

import { CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";
import { addDays } from "@/features/site-requests/utils/deviceStore";

const label = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

const chip = (active: boolean) => cn(
  "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm transition-colors",
  active ? "border-primary bg-brand-soft font-semibold text-primary" : "border-input bg-card hover:bg-muted",
);

/**
 * Quick dates plus a calendar button. The calendar button IS a real date input stretched
 * invisibly over the chip, so a tap opens the phone's own picker (iPhone ignores pickers
 * opened from code on hidden inputs).
 */
export function NeededByPicker({ value, onChange, today }: { value: string; onChange: (value: string) => void; today: string }) {
  const quick = [["Today", today], ["Tomorrow", addDays(today, 1)], ["In 3 days", addDays(today, 3)]] as const;
  const custom = value !== "" && !quick.some(([, date]) => date === value);

  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-medium">Needed by</legend>
      <div className="flex flex-wrap gap-2">
        {quick.map(([text, date]) => (
          <button key={text} type="button" aria-pressed={value === date} onClick={() => onChange(date)}
            className={cn(chip(value === date), "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none")}>
            {text}
          </button>
        ))}
        <label className={cn(chip(custom), "relative cursor-pointer has-focus-visible:ring-3 has-focus-visible:ring-ring/50")}>
          <CalendarDays aria-hidden className="size-4" />
          <span aria-hidden>{custom ? label(value) : "Pick date"}</span>
          <input type="date" min={today} value={custom ? value : ""}
            aria-label={custom ? `Needed by ${label(value)}. Change date` : "Pick a needed-by date"}
            onChange={(event) => event.target.value && onChange(event.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:cursor-pointer" />
        </label>
      </div>
      {value ? <p className="text-xs text-muted-foreground">Needed by {label(value)}</p> : null}
    </fieldset>
  );
}
