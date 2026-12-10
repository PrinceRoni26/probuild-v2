"use client";

import { useMemo, useState } from "react";
import { Check, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formulaQuantity } from "@/lib/formula";
import { formatNoteValue, key, missingText, nameLabels, runSteps, stepsOf } from "@/lib/notepad";
import { FormulaView } from "@/features/estimates/components/FormulaView";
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
  const labels = useMemo(() => nameLabels(text), [text]);
  // Every value known so far, to draw each calculation with its numbers put in (D-145).
  const known: Record<string, number> = { ...answers };
  steps.forEach((step) => { if (step.name && step.value !== null) known[key(step.name)] = step.value; });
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
          const askedName = asked ? step.text.replace(/=\s*\?$/, "").replace(/^\?\s*=/, "").trim() : "";
          return (
            <li key={index} className={cn("grid gap-1 rounded px-2 py-2 sm:grid-cols-[4.5rem_minmax(0,1fr)] sm:items-center sm:gap-3",
              index > 0 && "border-t", step === last && quantity && "bg-brand-soft")}>
              <span className="text-xs font-semibold text-muted-foreground">{step.label}</span>
              {asked ? (
                <span>
                  <span className="font-medium">{askedName}</span> ={" "}
                  {step.value !== null
                    ? <strong className="tabular-nums text-primary">{formatNoteValue(step.value)}{units[key(askedName)] ? ` ${units[key(askedName)]}` : ""}</strong>
                    : <span className="text-xs text-muted-foreground">type it above</span>}
                </span>
              ) : step.expression && step.name ? (
                <div className="grid gap-1 overflow-x-auto">
                  <FormulaView name={step.name} expression={step.expression} labels={labels}
                    values={step.value !== null ? known : undefined} result={step.value} />
                  {step.value === null && step.missing.length ? <span className="text-xs text-muted-foreground">{missingText(step.missing)}</span> : null}
                </div>
              ) : (
                <span className="font-mono text-xs">{step.working ?? step.text}</span>
              )}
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
