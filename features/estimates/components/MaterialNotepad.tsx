"use client";

import { useMemo, useState } from "react";
import { ListOrdered, NotebookPen, Play, StickyNote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { evaluateNotepad, formatNoteValue, missingText, stepsOf } from "@/lib/notepad";
import { readRecipe, writeRecipe, type BuilderStep } from "@/features/estimates/utils/stepRecipe";
import { StepBuilder } from "@/features/estimates/components/StepBuilder";
import { StepsRunner } from "@/features/estimates/components/StepsRunner";
import type { NoteBook } from "@/features/estimates/hooks/useNoteBook";

type Mode = "build" | "run" | "notes";

const MODES: { value: Mode; label: string; icon: typeof ListOrdered }[] = [
  { value: "build", label: "Steps", icon: ListOrdered },
  { value: "run", label: "Run steps", icon: Play },
  { value: "notes", label: "Free notes", icon: StickyNote },
];

/**
 * The estimator's own notepad for one material (D-141, D-143, D-144), in three tabs:
 * - Steps: build the solving with buttons (Ask for a value / Calculate), no typing rules.
 * - Run steps: type this job's values; every step shows its working; use the answer as the quantity.
 * - Free notes: write anything; lines with a calculation show their answer.
 * Saved per material and per person; only its owner sees it.
 */
export function MaterialNotepad({
  catalogItemId, itemName, unit = "", book, onClose, onUse, tall = false,
}: {
  catalogItemId: string;
  itemName: string;
  unit?: string;
  book: NoteBook;
  onClose: () => void;
  /** Puts the last step's answer into the quantity (Add material, Edit line). */
  onUse?: (quantity: string) => void;
  /** Taller notes box, for the Cost Catalog dialog. */
  tall?: boolean;
}) {
  const saved = book.get(catalogItemId)?.body ?? "";
  const [text, setText] = useState(saved);
  const [steps, setSteps] = useState<BuilderStep[]>(() => readRecipe(saved));
  const [mode, setMode] = useState<Mode>(() => (stepsOf(saved).inputs.length ? "run" : "build"));
  const [busy, setBusy] = useState(false);
  const [scrollTop, setScrollTop] = useState(0);
  const lines = useMemo(() => evaluateNotepad(text), [text]);
  const dirty = text !== saved;

  function changeSteps(next: BuilderStep[]) {
    setSteps(next);
    setText((current) => writeRecipe(current, next));
  }
  function switchTo(next: Mode) {
    // Coming back from the free notes: read the steps again (they may have been typed there).
    if (next === "build" && mode === "notes") setSteps(readRecipe(text));
    setMode(next);
  }
  async function save() {
    setBusy(true);
    await book.save(catalogItemId, text);
    setBusy(false);
  }
  function close() {
    if (dirty && !window.confirm("Close without saving your notepad changes?")) return;
    onClose();
  }
  function onKeyDown(event: React.KeyboardEvent) {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      if (dirty && !busy) void save();
    }
  }

  return (
    // Enter adds a line or moves on inside the notepad; it must not submit the form around it.
    <div className="grid gap-3 rounded-lg border bg-card p-3" onKeyDown={(event) => { onKeyDown(event); if (event.key === "Enter") event.stopPropagation(); }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm font-semibold"><NotebookPen className="size-4" aria-hidden /> Notepad · {itemName}</p>
        <span className="text-xs text-muted-foreground" aria-live="polite">{dirty ? "Unsaved changes" : saved ? "Saved" : "Only you see this"}</span>
      </div>

      <div className="flex w-fit max-w-full flex-wrap gap-1 rounded-lg bg-muted p-1" role="tablist" aria-label="Notepad">
        {MODES.map(({ value, label, icon: Icon }) => (
          <button key={value} type="button" role="tab" aria-selected={mode === value} onClick={() => switchTo(value)}
            disabled={value === "run" && steps.length === 0 && !stepsOf(text).lines.length}
            className={cn("inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-50",
              mode === value ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")}>
            <Icon className="size-4" aria-hidden /> {label}
          </button>
        ))}
      </div>

      {mode === "build" ? (
        <div className={cn("overflow-y-auto pr-1", tall ? "max-h-[26rem]" : "max-h-80")}>
          <StepBuilder steps={steps} onChange={changeSteps} itemName={itemName} />
        </div>
      ) : null}

      {mode === "run" ? <StepsRunner text={text} unit={unit} onUse={onUse} onBack={() => switchTo("build")} /> : null}

      {mode === "notes" ? (
        <>
          <div className={cn("relative flex overflow-hidden rounded-md border bg-background font-mono text-sm leading-6 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30", tall ? "h-80" : "h-48")}>
            <textarea aria-label={`Notes for ${itemName}`} wrap="off" spellCheck={false} maxLength={20000}
              className="h-full min-w-0 flex-1 resize-none overflow-auto bg-transparent px-3 py-2 whitespace-pre outline-none placeholder:text-muted-foreground"
              placeholder={"Anything you want to remember, e.g.\nsupplier quote 12/09: P145 per pc\n834.2 / 0.36 * 105%"}
              value={text} onChange={(e) => setText(e.target.value)} onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)} />
            {/* Answers, one per line, kept level with the text as it scrolls. */}
            <div aria-hidden className="w-36 shrink-0 overflow-hidden border-l bg-muted/40 px-3 py-2 text-right text-primary tabular-nums sm:w-44">
              <div style={{ transform: `translateY(${-scrollTop}px)` }}>
                {lines.map((line, index) => (
                  line.asks ? <div key={index} className="h-6 truncate font-sans text-xs leading-6 text-muted-foreground">asked in Run steps</div>
                    : line.value !== null ? <div key={index} className="h-6 truncate">= {formatNoteValue(line.value)}</div>
                    : line.missing.length ? (
                      <div key={index} className="h-6 truncate font-sans text-xs leading-6 text-muted-foreground" title={missingText(line.missing)}>{missingText(line.missing)}</div>
                    ) : <div key={index} className="h-6" />
                ))}
              </div>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Write anything here. A line with a calculation shows its answer. Your steps appear here as “Step 1: …” lines; change
            them in the Steps tab.
          </p>
        </>
      ) : null}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={close}>Close</Button>
        <Button type="button" size="sm" onClick={save} loading={busy} disabled={!dirty}>Save notepad</Button>
      </div>
    </div>
  );
}
