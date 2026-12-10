import { FORMULA_FUNCTIONS, runFormula } from "@/lib/formula";

/**
 * The material notepad's calculator (D-141, D-142): each line is either a note or a calculation.
 * - Names a value either way round: `area = length * width` or `length * width = area`.
 * - Names may have spaces (`number of chb = area * 12.5`) and any letter case; later (or earlier)
 *   lines use them as written. Lines can be in any order.
 * - A bare calculation (`834.2 / 0.36`) shows its answer. Anything else is a plain note.
 * - When a calculation uses a name with no value yet, the line says which ones it needs.
 * - `//` starts a comment. `1,039.26`, `60x60` and `5%` are understood.
 */
export type NoteLine = { value: number | null; name: string | null; missing: string[]; asks?: boolean };

export const NAME = /^[A-Za-z_][A-Za-z0-9_ ]{0,60}$/;
/** "Step 3:", "step 3.", "Step 3 -" at the start of a line. */
export const STEP_LABEL = /^\s*step\s*(\d+)\s*[:.)\-]?\s*/i;
const FUNCTIONS = new Set(FORMULA_FUNCTIONS);
export const key = (name: string) => name.trim().toLowerCase().replace(/\s+/g, "_");

function prepare(expression: string, names: string[]) {
  let text = expression
    .replace(/=\s*$/, "") // "834.2 / 0.36 =" still works
    .replace(/÷/g, "/").replace(/−/g, "-") // the step builder's ÷ and −
    .replace(/(\d),(?=\d{3}(?!\d))/g, "$1") // 1,039.26 → 1039.26
    .replace(/(\d|\))\s*[xX×]\s*(?=[\d(.])/g, "$1*"); // 60x60, 0.6 × 0.6
  // Names with spaces ("number of chb") become one word, longest first.
  for (const name of names) {
    if (!name.includes("_")) continue;
    const spaced = name.replace(/_/g, "\\s+");
    text = text.replace(new RegExp(`\\b${spaced}\\b`, "gi"), name);
  }
  return text.trim();
}

const isPlainNumber = (text: string) => /^\s*-?[\d,]*\.?\d+\s*$/.test(text);

/** Words in an expression that are not numbers or functions. */
function wordsIn(expression: string) {
  return [...new Set((expression.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? []).map((word) => word.toLowerCase()))]
    .filter((word) => !FUNCTIONS.has(word));
}

type Parsed =
  | { kind: "note" }
  | { kind: "ask"; name: string; label: string }
  | { kind: "word"; word: string }
  | { kind: "calc"; name: string | null; label: string | null; expression: string; plainNumber: boolean };

/** Which part of a line is the name and which is the calculation. */
function parseLine(raw: string): Parsed {
  const line = raw.replace(STEP_LABEL, "").trim();
  if (!line) return { kind: "note" };
  const at = line.indexOf("=");
  // `Length = ?` or `? = Length`: a value asked each time the steps run (D-143).
  const ask = /^(.+?)\s*=\s*\?$/.exec(line) ?? /^\?\s*=\s*(.+)$/.exec(line);
  if (ask && NAME.test(ask[1].trim())) return { kind: "ask", name: key(ask[1]), label: ask[1].trim() };
  if (at > 0 && at < line.length - 1 && line.indexOf("=", at + 1) < 0) {
    const left = line.slice(0, at).trim();
    const right = line.slice(at + 1).trim();
    // `area = length * width` (name on the left) or `length * width = area` (name on the right).
    if (NAME.test(left)) return { kind: "calc", name: key(left), label: left, expression: right, plainNumber: isPlainNumber(right) };
    if (NAME.test(right)) return { kind: "calc", name: key(right), label: right, expression: left, plainNumber: isPlainNumber(left) };
  }
  if (isPlainNumber(line)) return { kind: "note" };
  // A bare line counts as a calculation only if it has a number or an operator ("Flooring" is a note).
  if (!/[\d+\-*/^()×%]/.test(line)) return { kind: "word", word: key(line) };
  return { kind: "calc", name: null, label: null, expression: line, plainNumber: false };
}

export function evaluateNotepad(text: string, answers: Record<string, number> = {}): NoteLine[] {
  const lines = text.split("\n").map((raw) => parseLine(raw.replace(/\/\/.*$/, "").trim()));
  const names = [...new Set(lines.flatMap((line) => ((line.kind === "calc" || line.kind === "ask") && line.name ? [line.name] : [])))]
    .sort((a, b) => b.length - a.length);
  const values: Record<string, number> = { ...answers };

  // Lines may come in any order: keep going until no new value appears (at most once per line).
  let results: NoteLine[] = [];
  for (let pass = 0; pass <= lines.length; pass += 1) {
    const before = Object.keys(values).length;
    results = lines.map((line): NoteLine => {
      if (line.kind === "note") return { value: null, name: null, missing: [] };
      if (line.kind === "ask") return { value: values[line.name] ?? null, name: line.name, missing: [], asks: true };
      // A name on its own shows its value ("tiles"); any other word is a note.
      if (line.kind === "word") return { value: values[line.word] ?? null, name: null, missing: [] };
      const expression = prepare(line.expression, names);
      const result = runFormula(expression, values);
      if (result.ok) {
        if (line.name) values[line.name] = result.value;
        // `area = 834.2` just names a number: no answer to show.
        return { value: line.plainNumber ? null : result.value, name: line.name, missing: [] };
      }
      // Not a calculation at all (plain text), or one still waiting for values.
      const words = wordsIn(expression);
      const parses = runFormula(expression, Object.fromEntries(words.map((word) => [word, 1]))).ok;
      if (!parses) return { value: null, name: null, missing: [] };
      return { value: null, name: line.name, missing: words.filter((word) => !(word in values)) };
    });
    if (Object.keys(values).length === before) break;
  }
  return results;
}

/** 2,433.08 · 292 · 0.36 · 0.016 */
export function formatNoteValue(value: number) {
  // Small factors keep their digits (0.016 m, 0.0438 cu.m); everything else shows 2 decimals.
  const digits = Math.abs(value) < 10 ? 4 : 2;
  const factor = 10 ** digits;
  return (Math.round(value * factor) / factor).toLocaleString("en-PH", { maximumFractionDigits: digits });
}

/** "length, width" → shown as "needs length, width" (spaces back in names). */
export const missingText = (missing: string[]) => `needs ${missing.map((name) => name.replace(/_/g, " ")).join(", ")}`;

// Steps (D-143) ---------------------------------------------------------------------------------

export type StepInput = { name: string; label: string };
export type StepResult = {
  label: string; text: string; working: string | null; value: number | null; missing: string[];
  /** For drawing a calculation (D-145): the answer's name as written, and the calculation. */
  name: string | null; expression: string | null;
};

/**
 * The step recipe in a notepad: lines that start with "Step 1:", "Step 2:" … (or, when none do, every
 * line with a `?` or a calculation). `Length = ?` lines are the values asked each time.
 */
export function stepsOf(text: string) {
  const raw = text.split("\n").map((line) => line.replace(/\/\/.*$/, "").trim());
  const labelled = raw.filter((line) => STEP_LABEL.test(line));
  const chosen = labelled.length ? labelled : raw.filter((line) => {
    const parsed = parseLine(line);
    return parsed.kind === "ask" || (parsed.kind === "calc" && !parsed.plainNumber);
  });
  const inputs: StepInput[] = [];
  for (const line of chosen) {
    const parsed = parseLine(line);
    if (parsed.kind === "ask" && !inputs.some((input) => input.name === parsed.name)) inputs.push({ name: parsed.name, label: parsed.label });
  }
  return { lines: chosen, inputs };
}

/** Runs the steps with the answers typed in; each calculation shows its working, like on paper. */
export function runSteps(text: string, answers: Record<string, number>): StepResult[] {
  const { lines } = stepsOf(text);
  const results = evaluateNotepad(lines.join("\n"), answers);
  const known: Record<string, number> = { ...answers };
  results.forEach((result) => { if (result.name && result.value !== null) known[result.name] = result.value; });
  const names = Object.keys(known).sort((a, b) => b.length - a.length);

  return lines.map((line, index): StepResult => {
    const number = STEP_LABEL.exec(line)?.[1];
    const body = line.replace(STEP_LABEL, "").trim();
    const parsed = parseLine(body);
    const result = results[index];
    let working: string | null = null;
    if (parsed.kind === "calc" && result.value !== null && !parsed.plainNumber) {
      let shown = parsed.expression;
      for (const name of names) {
        const spaced = name.replace(/_/g, "\\s+");
        shown = shown.replace(new RegExp(`\\b${spaced}\\b`, "gi"), formatNoteValue(known[name]));
      }
      working = `${shown.replace(/\*/g, " × ").replace(/\//g, " ÷ ").replace(/\s+/g, " ").trim()} = ${formatNoteValue(result.value)}`;
    }
    return {
      label: number ? `Step ${number}` : `Step ${index + 1}`, text: body, working, value: result.value, missing: result.missing,
      name: parsed.kind === "calc" ? parsed.label ?? "Answer" : null,
      expression: parsed.kind === "calc" ? parsed.expression : null,
    };
  });
}

/**
 * Checks one "Calculate" step of the step builder (D-144) against the names of the steps before it.
 * Returns a plain message to show under the step, or null when it works.
 */
/** A calculation made ready for parsing: thousands commas, 60x60, ÷ and −, names with spaces as one word. */
export const prepareExpression = (expression: string, names: string[]) =>
  prepare(expression, [...new Set(names.map(key))].sort((a, b) => b.length - a.length));

export function checkStep(expression: string, earlier: string[]): string | null {
  const names = [...new Set(earlier.map(key).filter(Boolean))].sort((a, b) => b.length - a.length);
  const prepared = prepare(expression, names);
  if (!prepared) return "Build the calculation: click the names and signs below.";
  const unknown = wordsIn(prepared).find((word) => !names.includes(word));
  if (unknown) return `“${unknown.replace(/_/g, " ")}” is not an earlier step. Click a name below instead of typing it.`;
  const result = runFormula(prepared, Object.fromEntries(names.map((name) => [name, 1])));
  if (!result.ok && !/divides by zero/.test(result.error)) return result.error;
  return null;
}

/** How the estimator wrote each name (Length, number of chb), by its key (length, number_of_chb). */
export function nameLabels(text: string): Record<string, string> {
  const labels: Record<string, string> = {};
  for (const raw of text.split("\n")) {
    const parsed = parseLine(raw.replace(/\/\/.*$/, "").trim());
    if (parsed.kind === "ask") labels[parsed.name] = parsed.label;
    if (parsed.kind === "calc" && parsed.name && parsed.label) labels[parsed.name] = parsed.label;
  }
  return labels;
}
