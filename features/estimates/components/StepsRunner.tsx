"use client";

import { useMemo, useState } from "react";
import { Check, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formulaQuantity } from "@/lib/formula";
import { formatNoteValue, missingText, runSteps, stepsOf } from "@/lib/notepad";
import { unitsOf } from "@/features/estimates/utils/stepRecipe";

/**
 * "Run steps" (D-143): every `?` value of the material's step recipe as a box on one screen; the
 * steps below fill in as he types, each with its working (6 × 3 = 18). The last answer can go
 * into the quantity.
 */
export function StepsRunner({
  text, unit, onUse, onBack,
}: {
  text: string;
  unit: string;
  /** Puts the last answer into the quantity (Add material, Edit line). */
  onUse?: (quantity: string) => void;
  onBack: () => void;
}) {
  const { inputs } = useMemo(() => stepsOf(text), [text]);
  const units = useMemo(() => unitsOf(text), [text]);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const answers = Object.fromEntries(inputs.flatMap((input) => {
    const raw = typed[input.name]?.replace(/,/g, "").trim();
    const value = raw ? Number(raw) : Number.NaN;
    return Number.isFinite(value) ? [[input.name, value]] : [];
  }));
  const steps = runSteps(text, answers);
  const last = [...steps].reverse().find((step) => !/=\s*\?$/.test(step.text));
  const quantity = last?.value != null && last.value > 0 ? formulaQuantity(last.value) : null;

  return (
    <div className="grid gap-3" onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }}>
      {inputs.length ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {inputs.map((input, index) => (
            <label key={input.name} className="grid gap-1 text-xs font-medium">{input.label}{units[input.name] ? ` (${units[input.name]})` : ""}
              <Input autoFocus={index === 0} inputMode="decimal" className="text-right" value={typed[input.name] ?? ""}
                onChange={(e) => setTyped((current) => ({ ...current, [input.name]: e.target.value }))} />
            </label>
          ))}
        </div>
      ) : null}

      <ol className="grid gap-1 rounded-md border bg-background p-2 text-sm">
        {steps.map((step, index) => {
          const asked = /=\s*\?$/.test(step.text) || /^\?\s*=/.test(step.text);
          return (
            <li key={index} className={cn("grid gap-0.5 rounded px-2 py-1 sm:grid-cols-[4.5rem_minmax(0,1fr)_auto] sm:items-baseline sm:gap-3",
              step === last && quantity && "bg-brand-soft")}>
              <span className="text-xs font-semibold text-muted-foreground">{step.label}</span>
              <span className="min-w-0 truncate font-mono text-xs" title={step.text}>{step.text}</span>
              <span className={cn("text-right tabular-nums", step.working ? "font-medium text-primary" : "text-xs text-muted-foreground")}>
                {step.working ?? (asked ? (step.value !== null ? formatNoteValue(step.value) : "type it above")
                  : step.missing.length ? missingText(step.missing) : "")}
              </span>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onBack}><Pencil /> Edit steps</Button>
        {onUse ? (
          <Button type="button" size="sm" disabled={!quantity} onClick={() => quantity && onUse(quantity)}>
            <Check /> {quantity ? `Use ${quantity} ${unit} as quantity` : "Use as quantity"}
          </Button>
        ) : quantity ? <span className="text-sm">Answer <strong className="tabular-nums">{formatNoteValue(Number(quantity))}</strong> {unit}</span> : null}
      </div>
    </div>
  );
}
