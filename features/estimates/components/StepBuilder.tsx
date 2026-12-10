"use client";

import { useRef } from "react";
import { ArrowDown, ArrowUp, Calculator, CircleCheck, CircleAlert, Plus, Ruler, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { checkStep, NAME } from "@/lib/notepad";
import { stepId, type BuilderStep } from "@/features/estimates/utils/stepRecipe";
import { STEP_RECIPES, suggestedRecipes } from "@/features/estimates/utils/stepRecipes";
import { NativeSelect } from "@/components/app/FormField";
import { FormulaView } from "@/features/estimates/components/FormulaView";

const SIGNS = ["×", "÷", "+", "−", "(", ")", "%"];

/** What is wrong with a step, in plain words, or null. */
function problemOf(step: BuilderStep, index: number, steps: BuilderStep[]) {
  const name = step.name.trim();
  if (!name) return step.kind === "ask" ? "Name the value, e.g. Length." : "Name the answer, e.g. area.";
  if (!NAME.test(name)) return "Use letters, numbers and spaces only, starting with a letter.";
  const same = steps.findIndex((other) => other.name.trim().toLowerCase() === name.toLowerCase());
  if (same !== index) return `Step ${same + 1} already uses the name “${name}”.`;
  if (step.kind === "calc") return checkStep(step.expression, steps.slice(0, index).map((other) => other.name));
  return null;
}

/**
 * The step builder (D-144): the estimator builds his solving with buttons instead of typing rules.
 * "Ask for a value" is a measurement typed each time (Length, in m); "Calculate" works out a new
 * value from earlier steps, built by clicking their names and the signs. Every step says whether it
 * works. The rows are written into the notepad as "Step n:" lines.
 */
export function StepBuilder({ steps, onChange, itemName }: { steps: BuilderStep[]; onChange: (steps: BuilderStep[]) => void; itemName: string }) {
  const suggested = suggestedRecipes(itemName);
  const groups = [...new Set(STEP_RECIPES.map((recipe) => recipe.group))];
  /** Fills the steps from a ready recipe (D-149); asks first when there are steps already. */
  function applyRecipe(key: string) {
    const recipe = STEP_RECIPES.find((entry) => entry.key === key);
    if (!recipe) return;
    if (steps.length && !window.confirm(`Replace your ${steps.length} steps with “${recipe.name}”?`)) return;
    onChange(recipe.steps.map((step) => (step.kind === "ask"
      ? { id: stepId(), kind: "ask", name: step.name, unit: step.unit }
      : { id: stepId(), kind: "calc", name: step.name, expression: step.expression })));
  }
  const recipePicker = (
    <label className="grid gap-1 text-xs font-medium">{steps.length ? "Or start again from a ready recipe" : "Start from a ready recipe (you can change every step)"}
      <NativeSelect value="" onChange={(e) => applyRecipe(e.target.value)}>
        <option value="">Choose a recipe…</option>
        {suggested.length ? (
          <optgroup label={`Suggested for ${itemName}`}>
            {suggested.map((recipe) => <option key={`s-${recipe.key}`} value={recipe.key}>{recipe.name}</option>)}
          </optgroup>
        ) : null}
        {groups.map((group) => (
          <optgroup key={group} label={group}>
            {STEP_RECIPES.filter((recipe) => recipe.group === group).map((recipe) => <option key={recipe.key} value={recipe.key}>{recipe.name}</option>)}
          </optgroup>
        ))}
      </NativeSelect>
    </label>
  );
  const fields = useRef<Record<string, HTMLInputElement | null>>({});
  // How each name was written, for drawing the formulas (D-145).
  const labels = Object.fromEntries(steps.filter((step) => step.name.trim())
    .map((step) => [step.name.trim().toLowerCase().replace(/\s+/g, "_"), step.name.trim()]));

  const update = (id: string, patch: Partial<BuilderStep>) =>
    onChange(steps.map((step) => (step.id === id ? ({ ...step, ...patch } as BuilderStep) : step)));
  const move = (index: number, by: -1 | 1) => {
    const next = [...steps];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    onChange(next);
  };
  const add = (kind: BuilderStep["kind"]) => {
    const step: BuilderStep = kind === "ask"
      ? { id: stepId(), kind, name: "", unit: "" }
      : { id: stepId(), kind, name: "", expression: "" };
    onChange([...steps, step]);
    requestAnimationFrame(() => fields.current[`${step.id}-name`]?.focus());
  };
  /** Puts a name or sign where the cursor is in the step's calculation. */
  const insert = (step: Extract<BuilderStep, { kind: "calc" }>, piece: string) => {
    const field = fields.current[`${step.id}-expr`];
    const start = field?.selectionStart ?? step.expression.length;
    const end = field?.selectionEnd ?? start;
    const before = step.expression.slice(0, start);
    const spaced = `${before && !before.endsWith(" ") ? " " : ""}${piece} `;
    const expression = `${before}${spaced}${step.expression.slice(end)}`;
    update(step.id, { expression });
    requestAnimationFrame(() => {
      field?.focus();
      const at = start + spaced.length;
      field?.setSelectionRange(at, at);
    });
  };

  return (
    <div className="grid gap-2" onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }}>
      {steps.length === 0 ? recipePicker : null}
      {steps.length === 0 ? (
        <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
          Build your solving one step at a time. Start with what you measure on each job (<strong>Ask for a value</strong>, e.g. Length
          and Width), then the steps that work out from them (<strong>Calculate</strong>, e.g. area = Length × Width).
        </p>
      ) : null}

      <ol className="grid gap-2">
        {steps.map((step, index) => {
          const problem = problemOf(step, index, steps);
          const earlier = steps.slice(0, index).map((other) => other.name.trim()).filter(Boolean);
          return (
            <li key={step.id} className={cn("grid gap-2 rounded-lg border bg-background p-3", problem && "border-warning/60")}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-primary px-1.5 text-xs font-semibold text-primary-foreground tabular-nums">Step {index + 1}</span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                  {step.kind === "ask" ? <><Ruler className="size-3.5" aria-hidden /> Ask for a value</> : <><Calculator className="size-3.5" aria-hidden /> Calculate</>}
                </span>
                <span className="ml-auto flex gap-0.5">
                  <Button type="button" size="icon-sm" variant="ghost" aria-label={`Move step ${index + 1} up`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp /></Button>
                  <Button type="button" size="icon-sm" variant="ghost" aria-label={`Move step ${index + 1} down`} disabled={index === steps.length - 1} onClick={() => move(index, 1)}><ArrowDown /></Button>
                  <Button type="button" size="icon-sm" variant="ghost" aria-label={`Delete step ${index + 1}`} className="text-danger hover:text-danger"
                    onClick={() => onChange(steps.filter((other) => other.id !== step.id))}><Trash2 /></Button>
                </span>
              </div>

              {step.kind === "ask" ? (
                <div className="grid grid-cols-[1fr_6rem] gap-2">
                  <label className="grid gap-1 text-xs font-medium">What do you measure?
                    <Input ref={(el) => { fields.current[`${step.id}-name`] = el; }} placeholder="e.g. Length" maxLength={60}
                      value={step.name} onChange={(e) => update(step.id, { name: e.target.value })} />
                  </label>
                  <label className="grid gap-1 text-xs font-medium">Unit
                    <Input placeholder="m" maxLength={20} value={step.unit} onChange={(e) => update(step.id, { unit: e.target.value })} />
                  </label>
                </div>
              ) : (
                <div className="grid gap-2">
                  <div className="grid gap-2 sm:grid-cols-[10rem_auto_1fr] sm:items-end">
                    <label className="grid gap-1 text-xs font-medium">Name of the answer
                      <Input ref={(el) => { fields.current[`${step.id}-name`] = el; }} placeholder="e.g. area" maxLength={60}
                        value={step.name} onChange={(e) => update(step.id, { name: e.target.value })} />
                    </label>
                    <span className="hidden pb-2 text-sm text-muted-foreground sm:block">=</span>
                    <label className="grid gap-1 text-xs font-medium">Calculation
                      <Input ref={(el) => { fields.current[`${step.id}-expr`] = el; }} className="font-mono" placeholder="click the names and signs below"
                        maxLength={300} value={step.expression} onChange={(e) => update(step.id, { expression: e.target.value })} />
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-1" role="group" aria-label={`Insert into step ${index + 1}`}>
                    {earlier.length ? earlier.map((name) => (
                      <button key={name} type="button" onClick={() => insert(step, name)}
                        className="rounded-full border border-primary/40 bg-brand-soft px-2.5 py-0.5 text-xs font-medium hover:border-primary">{name}</button>
                    )) : <span className="text-xs text-muted-foreground">Add an “Ask for a value” step first to use it here.</span>}
                    <span className="mx-1 h-4 w-px bg-border" aria-hidden />
                    {SIGNS.map((sign) => (
                      <button key={sign} type="button" onClick={() => insert(step, sign)} aria-label={`Insert ${sign}`}
                        className="min-w-7 rounded border px-1.5 py-0.5 font-mono text-xs hover:border-primary">{sign}</button>
                    ))}
                    <span className="text-xs text-muted-foreground">· type numbers like 12.5</span>
                  </div>
                </div>
              )}

              {step.kind === "calc" && !problem ? (
                <div className="overflow-x-auto rounded-md bg-muted/40 px-3 py-2">
                  <FormulaView name={step.name.trim()} expression={step.expression} labels={labels} />
                </div>
              ) : null}
              <p className={cn("flex items-center gap-1.5 text-xs", problem ? "text-warning" : "text-success")}>
                {problem ? <CircleAlert className="size-3.5 shrink-0" aria-hidden /> : <CircleCheck className="size-3.5 shrink-0" aria-hidden />}
                {problem ?? (step.kind === "ask"
                  ? `Asks for ${step.name.trim()}${step.unit.trim() ? ` (${step.unit.trim()})` : ""} each time you run the steps.`
                  : `Works out ${step.name.trim()}.`)}
              </p>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => add("ask")}><Plus /> Ask for a value</Button>
        <Button type="button" variant="outline" size="sm" onClick={() => add("calc")}><Plus /> Calculate</Button>
      </div>
      {steps.length ? <div className="max-w-sm">{recipePicker}</div> : null}
    </div>
  );
}
