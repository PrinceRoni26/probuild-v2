"use client";

import { useState } from "react";
import { Calculator, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { checkFormula, FORMULA_FUNCTIONS, formulaQuantity, runFormula } from "@/lib/formula";
import { NativeSelect } from "@/components/app/FormField";
import { FORMULA_TEMPLATES, suggestedTemplates } from "@/features/estimates/utils/formulaTemplates";
import type { FormulaBook } from "@/features/estimates/hooks/useFormulaBook";

/** Enter inside the panel must not submit the form it sits in (the picker's "Add to estimate"). */
const noSubmit = (event: React.KeyboardEvent) => { if (event.key === "Enter") event.preventDefault(); };

/**
 * "Use formula" for one material (D-133). The estimator's own formula, with inputs they named
 * themselves, runs only here, when they ask for it; "Use this quantity" fills the quantity.
 * Without a formula yet, the panel opens on writing one.
 */
export function FormulaPanel({
  catalogItemId, itemName, unit, book, onUse, onClose,
}: {
  catalogItemId: string;
  /** Used to suggest common formulas first (D-137). */
  itemName: string;
  unit: string;
  book: FormulaBook;
  /** Fills the quantity. Left out on the Cost Catalog page, where the inputs only try the formula. */
  onUse?: (quantity: string) => void;
  onClose: () => void;
}) {
  const formula = book.get(catalogItemId);
  const [editing, setEditing] = useState(!formula);
  const [inputsText, setInputsText] = useState(formula?.inputs.join(", ") ?? "");
  const [expression, setExpression] = useState(formula?.expression ?? "");
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [templateKey, setTemplateKey] = useState("");
  const suggested = suggestedTemplates(itemName);
  const template = FORMULA_TEMPLATES.find((entry) => entry.key === templateKey);
  const groups = [...new Set(FORMULA_TEMPLATES.map((entry) => entry.group))];
  function pickTemplate(key: string) {
    setTemplateKey(key);
    const picked = FORMULA_TEMPLATES.find((entry) => entry.key === key);
    if (!picked) return;
    setInputsText(picked.inputs.join(", "));
    setExpression(picked.expression);
  }

  const inputs = inputsText.split(",").map((name) => name.trim()).filter(Boolean);
  const problem = expression.trim() ? checkFormula(expression, inputs) : null;

  async function save() {
    setBusy(true);
    const saved = await book.save(catalogItemId, inputs, expression.trim());
    setBusy(false);
    if (saved) setEditing(false);
  }
  async function remove() {
    setBusy(true);
    const ok = await book.remove(catalogItemId);
    setBusy(false);
    if (ok) { setEditing(true); setExpression(""); }
  }

  if (editing || !formula) {
    return (
      <div className="grid gap-2 rounded-lg border bg-card p-3" onKeyDown={noSubmit}>
        <p className="flex items-center gap-1.5 text-sm font-semibold"><Calculator className="size-4" aria-hidden /> {formula ? "Edit your formula" : "Write your formula for this material"}</p>
        <label className="grid gap-1 text-xs font-medium">Start from a common formula (optional; you can change it after)
          <NativeSelect value={templateKey} onChange={(e) => pickTemplate(e.target.value)}>
            <option value="">Choose a common formula…</option>
            {suggested.length ? (
              <optgroup label="Suggested for this item">
                {suggested.map((entry) => <option key={`s-${entry.key}`} value={entry.key}>{entry.name}</option>)}
              </optgroup>
            ) : null}
            {groups.map((group) => (
              <optgroup key={group} label={group}>
                {FORMULA_TEMPLATES.filter((entry) => entry.group === group)
                  .map((entry) => <option key={entry.key} value={entry.key}>{entry.name}</option>)}
              </optgroup>
            ))}
          </NativeSelect>
        </label>
        {template ? <p className="text-xs text-muted-foreground">{template.note}</p> : null}
        <label className="grid gap-1 text-xs font-medium">Inputs (separate with commas)
          <Input value={inputsText} maxLength={300} placeholder="e.g. area, waste" onChange={(e) => setInputsText(e.target.value)} />
        </label>
        <label className="grid gap-1 text-xs font-medium">Formula (gives the quantity in {unit || "the item's unit"})
          <Input value={expression} maxLength={500} className="font-mono" placeholder="ceil(area / (0.6 * 0.6) * (1 + waste / 100))"
            onChange={(e) => setExpression(e.target.value)} aria-invalid={Boolean(problem)} />
        </label>
        <p className={`text-xs ${problem ? "text-danger" : "text-muted-foreground"}`}>
          {problem ?? `Use your inputs, numbers, + − × ÷ (* /), ^ and ( ). Functions: ${FORMULA_FUNCTIONS.join(", ")}. Only you see your formulas.`}
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={formula ? () => setEditing(false) : onClose}>Cancel</Button>
          <Button type="button" size="sm" loading={busy} disabled={!expression.trim() || inputs.length === 0 || Boolean(problem)} onClick={save}>Save formula</Button>
        </div>
      </div>
    );
  }

  const numbers = Object.fromEntries(formula.inputs.map((name) => [name, values[name]?.trim() ? Number(values[name]) : Number.NaN]));
  const allFilled = formula.inputs.every((name) => values[name]?.trim());
  const result = allFilled ? runFormula(formula.expression, numbers) : null;
  const quantity = result?.ok && result.value > 0 ? formulaQuantity(result.value) : null;

  return (
    <div className="grid gap-2 rounded-lg border bg-card p-3" onKeyDown={noSubmit}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex items-center gap-1.5 text-sm font-semibold"><Calculator className="size-4" aria-hidden /> Your formula</p>
        <code className="min-w-0 flex-1 truncate rounded bg-muted px-1.5 py-0.5 text-xs" title={formula.expression}>{formula.expression}</code>
        <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(true)} disabled={busy}><Pencil /> Edit</Button>
        <Button type="button" variant="ghost" size="sm" onClick={remove} loading={busy} aria-label="Delete formula"><Trash2 /></Button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {formula.inputs.map((name, index) => (
          <label key={name} className="grid gap-1 text-xs font-medium">{name}
            <Input autoFocus={index === 0} inputMode="decimal" className="text-right" value={values[name] ?? ""}
              onChange={(e) => setValues((current) => ({ ...current, [name]: e.target.value }))} />
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={`text-sm ${result && !result.ok ? "text-danger" : ""}`}>
          {!allFilled ? <span className="text-muted-foreground">{onUse ? "Fill in every input." : "Fill in the inputs to try it."}</span>
            : result && !result.ok ? result.error
            : quantity ? <>Quantity <strong className="tabular-nums">{quantity}</strong> {unit}</>
            : "The result must be more than zero."}
        </p>
        <div className="flex gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>Close</Button>
          {onUse ? <Button type="button" size="sm" disabled={!quantity} onClick={() => quantity && onUse(quantity)}>Use this quantity</Button> : null}
        </div>
      </div>
    </div>
  );
}
