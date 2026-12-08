import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { passwordStrength, STRENGTH_LABELS, type StrengthLevel } from "@/features/settings/utils/passwordStrength";

const BAR: Record<StrengthLevel, string> = {
  0: "bg-border",
  1: "bg-danger",
  2: "bg-warning",
  3: "bg-success",
  4: "bg-success",
};
const TEXT: Record<StrengthLevel, string> = {
  0: "text-muted-foreground",
  1: "text-danger",
  2: "text-warning",
  3: "text-success",
  4: "text-success",
};

/** Four-segment meter, the level in words, and what makes a password stronger (D-095). */
export function PasswordStrength({ value, avoid, id }: { value: string; avoid?: string[]; id?: string }) {
  const { level, rules, guessable } = passwordStrength(value, { avoid });
  return (
    <div id={id} className="grid gap-2">
      <div className="flex items-center gap-3">
        <div aria-hidden className="grid flex-1 grid-cols-4 gap-1">
          {[1, 2, 3, 4].map((step) => (
            <span key={step} className={cn("h-1.5 rounded-full transition-colors", value && level >= step ? BAR[level] : "bg-border")} />
          ))}
        </div>
        <p aria-live="polite" className={cn("min-w-16 text-right text-xs font-semibold", TEXT[level])}>
          <span className="sr-only">Password strength: </span>{value ? STRENGTH_LABELS[level] : ""}
        </p>
      </div>
      <ul className="grid gap-1 text-xs sm:grid-cols-2">
        {rules.map((rule) => (
          <li key={rule.key} className={cn("flex items-center gap-1.5", rule.met ? "text-success" : "text-muted-foreground")}>
            {rule.met ? <Check aria-hidden className="size-3.5 shrink-0" /> : <X aria-hidden className="size-3.5 shrink-0" />}
            {rule.label}<span className="sr-only">{rule.met ? " (done)" : " (not yet)"}</span>
          </li>
        ))}
      </ul>
      {value && guessable ? <p className="text-xs text-danger">Easy to guess: avoid common words, your name, and runs like 1234 or aaaa.</p> : null}
    </div>
  );
}
