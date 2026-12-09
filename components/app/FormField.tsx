import type { ComponentProps, ReactNode } from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const OPTIONAL = /\s*\(optional\)\s*$/i;
const REQUIRED = /\s*\(required\)\s*$/i;

/**
 * Label text with the standard markers (D-050): a red * when the field is required and a
 * small gray "(optional)" when it is not. "(optional)" / "(required)" at the end of a label
 * string are turned into these markers. Without either, the * appears automatically when
 * the field inside the surrounding `group/field` has `required`.
 */
export function FieldLabelText({ label, required }: { label: string; required?: boolean }) {
  const optional = OPTIONAL.test(label);
  const forced = required ?? REQUIRED.test(label);
  const text = label.replace(OPTIONAL, "").replace(REQUIRED, "");
  return (
    <>
      <span>
        {text}
        {forced ? (
          <span aria-hidden className="ml-0.5 text-danger">*</span>
        ) : optional ? null : (
          <span aria-hidden className="ml-0.5 hidden text-danger group-has-[[required]]/field:inline">*</span>
        )}
      </span>
      {optional ? <span className="text-xs font-normal text-muted-foreground">(optional)</span> : null}
    </>
  );
}

export function FormField({
  label,
  htmlFor,
  hint,
  children,
  className,
}: {
  label: string;
  htmlFor: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("group/field grid content-start gap-1.5", className)}>
      <Label htmlFor={htmlFor} className="gap-1.5 leading-snug">
        <FieldLabelText label={label} />
      </Label>
      {children}
      {/* Filled by lib/fieldErrors.ts when the field fails validation (D-050). */}
      <p id={`${htmlFor}-error`} aria-live="polite" className="text-xs font-medium text-danger empty:hidden" />
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** Plain native select styled like the shadcn input (simple, accessible, form-friendly). */
export function NativeSelect({ className, ...props }: ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "h-9 w-full min-w-0 rounded-lg border border-input bg-card px-2.5 text-sm max-sm:min-h-11 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-input/30",
        className,
      )}
      {...props}
    />
  );
}
