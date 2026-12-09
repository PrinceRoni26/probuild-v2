"use client";

import { useRef, type ReactNode } from "react";

export type WorkspaceTabItem<T extends string> = { value: T; label: ReactNode; count?: number; color?: string };

export default function WorkspaceTabSwitch<T extends string>({ items, value, onChange, label, disabled = false, mode = "section", idPrefix, panelId, className = "" }: {
  items: readonly WorkspaceTabItem<T>[]; value: T; onChange: (value: T) => void; label: string;
  disabled?: boolean; mode?: "filter" | "section" | "panel"; idPrefix?: string; panelId?: string; className?: string;
}) {
  const buttons = useRef(new Map<T, HTMLButtonElement>());
  return <nav aria-label={label} role={mode === "panel" ? "tablist" : undefined} className={`flex w-fit max-w-full flex-wrap items-center gap-1 overflow-x-auto rounded-lg bg-muted p-1 ${className}`}>
    {items.map((item, index) => <button key={item.value} type="button" data-workspace-tab="true" data-selected={value === item.value}
      className={"flex min-h-9 max-sm:min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-3 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 "
        + (value === item.value ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")} disabled={disabled}
      ref={(element) => { if (element) buttons.current.set(item.value, element); else buttons.current.delete(item.value); }}
      role={mode === "panel" ? "tab" : undefined} aria-selected={mode === "panel" ? value === item.value : undefined}
      aria-pressed={mode === "filter" ? value === item.value : undefined} aria-current={mode === "section" && value === item.value ? "page" : undefined}
      id={idPrefix ? `${idPrefix}-${item.value}` : undefined} aria-controls={panelId}
      tabIndex={mode === "panel" ? value === item.value ? 0 : -1 : undefined}
      onClick={() => onChange(item.value)} onKeyDown={(event) => {
        if (disabled) return;
        const next = event.key === "ArrowRight" ? (index + 1) % items.length : event.key === "ArrowLeft" ? (index + items.length - 1) % items.length : event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : null;
        if (next === null) return;
        event.preventDefault(); onChange(items[next].value); buttons.current.get(items[next].value)?.focus();
      }}>
      <span>{item.label}</span>
      {item.count !== undefined && <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums">{item.count}</span>}
    </button>)}
  </nav>;
}
