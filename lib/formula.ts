/**
 * Material formulas (D-133): a small, safe arithmetic language the estimator writes per material,
 * e.g. `ceil(area / (0.6 * 0.6) * (1 + waste / 100))`. No `eval`: the text is parsed here.
 *
 * Numbers, the estimator's own inputs (letters, numbers and _; case does not matter),
 * + - * / ^ and parentheses, and the functions ceil, floor, round(x[, digits]), min, max, abs, sqrt.
 */

export type FormulaNode = Node;
type Node =
  | { kind: "num"; value: number }
  | { kind: "pct"; arg: Node }
  | { kind: "var"; name: string }
  | { kind: "neg"; arg: Node }
  | { kind: "bin"; op: "+" | "-" | "*" | "/" | "^"; left: Node; right: Node }
  | { kind: "call"; name: string; args: Node[] };

const FUNCTIONS: Record<string, { min: number; max: number; fn: (...args: number[]) => number }> = {
  ceil: { min: 1, max: 1, fn: Math.ceil },
  floor: { min: 1, max: 1, fn: Math.floor },
  round: {
    min: 1, max: 2,
    fn: (x, digits = 0) => {
      const factor = 10 ** Math.max(0, Math.min(6, Math.trunc(digits)));
      return Math.sign(x) * Math.round(Math.abs(x) * factor) / factor;
    },
  },
  min: { min: 1, max: 12, fn: Math.min },
  max: { min: 1, max: 12, fn: Math.max },
  abs: { min: 1, max: 1, fn: Math.abs },
  sqrt: { min: 1, max: 1, fn: Math.sqrt },
};

export const FORMULA_FUNCTIONS = Object.keys(FUNCTIONS);
export const INPUT_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,29}$/;

class FormulaError extends Error {}

type Token = { type: "num"; value: number } | { type: "id"; value: string } | { type: "op"; value: string };

function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (/\s/.test(ch)) { i++; continue; }
    const number = /^(\d+(\.\d*)?|\.\d+)/.exec(text.slice(i));
    if (number) {
      tokens.push({ type: "num", value: Number(number[0]) });
      i += number[0].length;
      continue;
    }
    const ident = /^[A-Za-z_][A-Za-z0-9_]*/.exec(text.slice(i));
    if (ident) {
      tokens.push({ type: "id", value: ident[0].toLowerCase() });
      i += ident[0].length;
      continue;
    }
    if ("+-*/^(),%".includes(ch)) { tokens.push({ type: "op", value: ch }); i++; continue; }
    if (ch === "×") { tokens.push({ type: "op", value: "*" }); i++; continue; }
    throw new FormulaError(`“${ch}” is not allowed in a formula.`);
  }
  return tokens;
}

function parse(text: string): Node {
  const tokens = tokenize(text);
  let pos = 0;
  const peek = () => tokens[pos];
  const isOp = (value: string) => peek()?.type === "op" && peek()!.value === value;
  const expectOp = (value: string) => {
    if (!isOp(value)) throw new FormulaError(value === ")" ? "A closing bracket ) is missing." : `Expected “${value}”.`);
    pos++;
  };

  function expression(): Node {
    let node = term();
    while (isOp("+") || isOp("-")) {
      const op = tokens[pos++].value as "+" | "-";
      node = { kind: "bin", op, left: node, right: term() };
    }
    return node;
  }
  function term(): Node {
    let node = unary();
    while (isOp("*") || isOp("/")) {
      const op = tokens[pos++].value as "*" | "/";
      node = { kind: "bin", op, left: node, right: unary() };
    }
    return node;
  }
  function unary(): Node {
    if (isOp("-")) { pos++; return { kind: "neg", arg: unary() }; }
    if (isOp("+")) { pos++; return unary(); }
    return power();
  }
  function power(): Node {
    let base = primary();
    // 5% → 0.05, waste% → waste ÷ 100
    while (isOp("%")) { pos++; base = { kind: "pct", arg: base }; }
    if (isOp("^")) { pos++; return { kind: "bin", op: "^", left: base, right: unary() }; }
    return base;
  }
  function primary(): Node {
    const token = peek();
    if (!token) throw new FormulaError("The formula ends too early.");
    if (token.type === "num") { pos++; return { kind: "num", value: token.value }; }
    if (token.type === "id") {
      pos++;
      if (isOp("(")) {
        const spec = FUNCTIONS[token.value];
        if (!spec) throw new FormulaError(`“${token.value}” is not a function. Use ${FORMULA_FUNCTIONS.join(", ")}.`);
        pos++;
        const args: Node[] = [];
        if (!isOp(")")) {
          args.push(expression());
          while (isOp(",")) { pos++; args.push(expression()); }
        }
        expectOp(")");
        if (args.length < spec.min || args.length > spec.max) {
          throw new FormulaError(`${token.value}() takes ${spec.min === spec.max ? spec.min : `${spec.min} to ${spec.max}`} value${spec.max === 1 ? "" : "s"}.`);
        }
        return { kind: "call", name: token.value, args };
      }
      return { kind: "var", name: token.value };
    }
    if (token.value === "(") {
      pos++;
      const node = expression();
      expectOp(")");
      return node;
    }
    throw new FormulaError(`“${token.value}” is in the wrong place.`);
  }

  if (tokens.length === 0) throw new FormulaError("Write the formula.");
  const node = expression();
  if (pos < tokens.length) throw new FormulaError(`“${tokens[pos].value}” is in the wrong place.`);
  return node;
}

function variables(node: Node, into = new Set<string>()): Set<string> {
  if (node.kind === "var") into.add(node.name);
  else if (node.kind === "neg" || node.kind === "pct") variables(node.arg, into);
  else if (node.kind === "bin") { variables(node.left, into); variables(node.right, into); }
  else if (node.kind === "call") node.args.forEach((arg) => variables(arg, into));
  return into;
}

function evaluate(node: Node, values: Record<string, number>): number {
  switch (node.kind) {
    case "num": return node.value;
    case "var": {
      const value = values[node.name];
      if (value === undefined || !Number.isFinite(value)) throw new FormulaError(`Enter a number for ${node.name}.`);
      return value;
    }
    case "neg": return -evaluate(node.arg, values);
    case "pct": return evaluate(node.arg, values) / 100;
    case "call": return FUNCTIONS[node.name].fn(...node.args.map((arg) => evaluate(arg, values)));
    case "bin": {
      const left = evaluate(node.left, values);
      const right = evaluate(node.right, values);
      if (node.op === "+") return left + right;
      if (node.op === "-") return left - right;
      if (node.op === "*") return left * right;
      if (node.op === "^") return left ** right;
      if (right === 0) throw new FormulaError("The formula divides by zero.");
      return left / right;
    }
  }
}

/** Checks a formula against its inputs. Returns an error message, or null when it is fine. */
export function checkFormula(expression: string, inputs: string[]): string | null {
  const bad = inputs.find((input) => !INPUT_NAME.test(input));
  if (bad !== undefined) return `Input “${bad}” must start with a letter and use only letters, numbers and _.`;
  const names = inputs.map((input) => input.toLowerCase());
  if (new Set(names).size !== names.length) return "Each input needs a different name.";
  const clash = names.find((name) => name in FUNCTIONS);
  if (clash) return `“${clash}” is a function name; call the input something else.`;
  try {
    const used = variables(parse(expression));
    const unknown = [...used].find((name) => !names.includes(name));
    if (unknown) return `“${unknown}” is not one of the inputs. Add it as an input or fix the name.`;
    return null;
  } catch (error) {
    if (error instanceof FormulaError) return error.message;
    throw error;
  }
}

/** Runs a formula. `values` are keyed by input name (any case). */
export function runFormula(expression: string, values: Record<string, number>):
  { ok: true; value: number } | { ok: false; error: string } {
  try {
    const lowered = Object.fromEntries(Object.entries(values).map(([key, value]) => [key.toLowerCase(), value]));
    const value = evaluate(parse(expression), lowered);
    if (!Number.isFinite(value)) return { ok: false, error: "The result is not a number. Check the inputs." };
    return { ok: true, value };
  } catch (error) {
    if (error instanceof FormulaError) return { ok: false, error: error.message };
    throw error;
  }
}

/** Quantity text for a line: 2 decimals at most (quantities are stored to 0.01), no trailing zeros. */
export function formulaQuantity(value: number) {
  return String(Math.round(value * 100) / 100);
}

/** The formula's structure, to draw it like on paper (D-145), or null when it does not parse. */
export function parseFormula(expression: string): FormulaNode | null {
  try {
    return parse(expression);
  } catch (error) {
    if (error instanceof FormulaError) return null;
    throw error;
  }
}
