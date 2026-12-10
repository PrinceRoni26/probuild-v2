import { NAME, STEP_LABEL } from "@/lib/notepad";

/**
 * The step builder's model (D-144): the "Step n:" lines of a material notepad as editable rows.
 * The builder writes them back as text, so the notepad, Run steps and free notes all read the same
 * thing. Lines that are not steps (free notes) are kept as they are.
 */
export type BuilderStep =
  | { id: string; kind: "ask"; name: string; unit: string }
  | { id: string; kind: "calc"; name: string; expression: string };

let counter = 0;
export const stepId = () => `step-${Date.now().toString(36)}-${(counter += 1)}`;

/** The "Step n:" lines of the notepad, as builder rows. */
export function readRecipe(text: string): BuilderStep[] {
  return text.split("\n").filter((line) => STEP_LABEL.test(line)).map((line): BuilderStep => {
    const [body, comment = ""] = line.replace(STEP_LABEL, "").split("//");
    const clean = body.trim();
    const ask = /^(.+?)\s*=\s*\?$/.exec(clean) ?? /^\?\s*=\s*(.+)$/.exec(clean);
    if (ask) return { id: stepId(), kind: "ask", name: ask[1].trim(), unit: comment.trim() };
    const at = clean.indexOf("=");
    if (at > 0) {
      const left = clean.slice(0, at).trim();
      const right = clean.slice(at + 1).trim();
      if (NAME.test(left) && !NAME.test(right)) return { id: stepId(), kind: "calc", name: left, expression: right };
      if (NAME.test(right)) return { id: stepId(), kind: "calc", name: right, expression: left };
      return { id: stepId(), kind: "calc", name: left, expression: right };
    }
    return { id: stepId(), kind: "calc", name: "", expression: clean };
  });
}

/** One row as a notepad line, written the estimator's way: `Step 3: Length × Width = area`. */
function line(step: BuilderStep, index: number) {
  const label = `Step ${index + 1}:`;
  if (step.kind === "ask") return `${label} ${step.name.trim()} = ?${step.unit.trim() ? ` // ${step.unit.trim()}` : ""}`;
  return `${label} ${step.expression.trim()} = ${step.name.trim()}`;
}

/** The notepad text with its step lines replaced by these rows (where the first step was; else on top). */
export function writeRecipe(text: string, steps: BuilderStep[]) {
  const lines = text.split("\n");
  const first = lines.findIndex((each) => STEP_LABEL.test(each));
  const others = lines.filter((each) => !STEP_LABEL.test(each));
  const recipe = steps.map(line);
  const at = first < 0 ? 0 : lines.slice(0, first).filter((each) => !STEP_LABEL.test(each)).length;
  const merged = [...others.slice(0, at), ...recipe, ...others.slice(at)];
  // No trailing empty line from an empty notepad.
  return merged.join("\n").replace(/\n+$/, "");
}

/** Units typed for the asked values, by name (lowercase, spaces as _). */
export function unitsOf(text: string) {
  return Object.fromEntries(readRecipe(text).flatMap((step) =>
    step.kind === "ask" && step.unit ? [[step.name.trim().toLowerCase().replace(/\s+/g, "_"), step.unit]] : []));
}
