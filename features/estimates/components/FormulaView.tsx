import { Fragment } from "react";
import { cn } from "@/lib/utils";
import { parseFormula, type FormulaNode } from "@/lib/formula";
import { formatNoteValue, prepareExpression } from "@/lib/notepad";

const FUNCTION_NAMES: Record<string, string> = {
  ceil: "round up", floor: "round down", round: "round", min: "smallest of", max: "largest of", abs: "size of", sqrt: "√",
};

type DrawProps = { node: FormulaNode; labels: Record<string, string>; values?: Record<string, number> };

const isSum = (node: FormulaNode) => node.kind === "bin" && (node.op === "+" || node.op === "-");

function Paren({ show, children }: { show: boolean; children: React.ReactNode }) {
  return show ? <>(<span className="inline-flex items-center">{children}</span>)</> : <>{children}</>;
}

/** One part of a formula, drawn like on paper: stacked fractions, × signs, the estimator's own names. */
function Draw({ node, labels, values }: DrawProps) {
  switch (node.kind) {
    case "num":
      return <span className="tabular-nums">{formatNoteValue(node.value)}</span>;
    case "var": {
      const value = values?.[node.name];
      return value !== undefined
        ? <span className="font-semibold tabular-nums text-primary">{formatNoteValue(value)}</span>
        : <span className="font-medium">{labels[node.name] ?? node.name.replace(/_/g, " ")}</span>;
    }
    case "pct":
      return <><Draw node={node.arg} labels={labels} values={values} />%</>;
    case "neg":
      return <>−<Paren show={isSum(node.arg)}><Draw node={node.arg} labels={labels} values={values} /></Paren></>;
    case "call":
      return (
        <span className="inline-flex items-center">
          <span className="text-muted-foreground">{FUNCTION_NAMES[node.name] ?? node.name}</span>(
          {node.args.map((arg, index) => (
            <Fragment key={index}>{index ? ", " : ""}<Draw node={arg} labels={labels} values={values} /></Fragment>
          ))})
        </span>
      );
    case "bin":
      if (node.op === "/") {
        return (
          <span className="mx-0.5 inline-flex flex-col items-center align-middle leading-tight">
            <span className="px-1"><Draw node={node.left} labels={labels} values={values} /></span>
            <span className="w-full border-t border-current px-1 pt-0.5"><Draw node={node.right} labels={labels} values={values} /></span>
          </span>
        );
      }
      if (node.op === "^") {
        return (
          <span className="inline-flex items-start">
            <Paren show={node.left.kind === "bin"}><Draw node={node.left} labels={labels} values={values} /></Paren>
            <sup className="text-[0.7em]"><Draw node={node.right} labels={labels} values={values} /></sup>
          </span>
        );
      }
      return (
        <span className="inline-flex items-center gap-1">
          <Paren show={node.op === "*" && isSum(node.left)}><Draw node={node.left} labels={labels} values={values} /></Paren>
          <span className="text-muted-foreground">{node.op === "*" ? "×" : node.op === "-" ? "−" : "+"}</span>
          <Paren show={(node.op === "*" && isSum(node.right)) || (node.op === "-" && isSum(node.right))}>
            <Draw node={node.right} labels={labels} values={values} />
          </Paren>
        </span>
      );
  }
}

/**
 * A step's calculation drawn like on paper (D-145):
 *   area = Length × Width
 *        = 6 × 3          (when the values are known)
 *        = 18
 * `labels` maps names (lowercase, spaces as _) to how the estimator wrote them.
 */
export function FormulaView({
  name, expression, labels, values, result, className,
}: {
  name: string;
  expression: string;
  labels: Record<string, string>;
  values?: Record<string, number>;
  result?: number | null;
  className?: string;
}) {
  const node = parseFormula(prepareExpression(expression, Object.keys(labels)));
  if (!node) return null;
  const known = values && Object.keys(values).length > 0;
  return (
    <div className={cn("grid w-fit grid-cols-[auto_auto_auto] items-center gap-x-2 gap-y-1.5 text-base", className)} aria-label={`${name} = ${expression}`}>
      <span className="font-medium">{name}</span>
      <span>=</span>
      <span className="inline-flex items-center"><Draw node={node} labels={labels} /></span>
      {known ? (
        <>
          <span />
          <span>=</span>
          <span className="inline-flex items-center"><Draw node={node} labels={labels} values={values} /></span>
        </>
      ) : null}
      {result !== undefined && result !== null ? (
        <>
          <span />
          <span>=</span>
          <span className="font-semibold tabular-nums">{formatNoteValue(result)}</span>
        </>
      ) : null}
    </div>
  );
}
