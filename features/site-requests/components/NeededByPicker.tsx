"use client";

import { useRef } from "react";
import { CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";
import { addDays } from "@/features/site-requests/utils/deviceStore";

const label = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

const chip = (active: boolean) => cn(
  "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
  active ? "border-primary bg-brand-soft font-semibold text-primary" : "border-input bg-card hover:bg-muted",
);

/** Quick dates plus a calendar button (native date picker, no text box to type in). */
export function NeededByPicker({ value, onChange, today }: { value: string; onChange: (value: string) => void; today: string }) {
  const input = useRef<HTMLInputElement>(null);
  const quick = [["Today", today], ["Tomorrow", addDays(today, 1)], ["In 3 days", addDays(today, 3)]] as const;
  const custom = value !== "" && !quick.some(([, date]) => date === value);

  function openCalendar() {
    const el = input.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      el.focus();
      el.click();
    }
  }

  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-medium">Needed by</legend>
      <div className="flex flex-wrap gap-2">
        {quick.map(([text, date]) => (
          <button key={text} type="button" className={chip(value === date)} aria-pressed={value === date} onClick={() => onChange(date)}>{text}</button>
        ))}
        <button type="button" className={chip(custom)} aria-pressed={custom} onClick={openCalendar}
          aria-label={custom ? `Needed by ${label(value)}. Change date` : "Pick a date"}>
          <CalendarDays aria-hidden className="size-4" />
          {custom ? label(value) : "Pick date"}
        </button>
        <input ref={input} type="date" tabIndex={-1} aria-hidden="true" min={today} value={value}
          onChange={(event) => event.target.value && onChange(event.target.value)}
          className="pointer-events-none absolute h-0 w-0 opacity-0" />
      </div>
      {value ? <p className="text-xs text-muted-foreground">Needed by {label(value)}</p> : null}
    </fieldset>
  );
}
