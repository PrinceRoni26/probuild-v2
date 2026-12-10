"use client";

import { useMemo, useRef, useState } from "react";
import { NotebookPen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { evaluateNotepad, formatNoteValue } from "@/lib/notepad";
import type { NoteBook } from "@/features/estimates/hooks/useNoteBook";

const EXAMPLE = "floor area = 834.2\ntile = 0.6 x 0.6\ntiles = floor_area / tile * 105%\nceil(tiles)";

/**
 * The estimator's own notepad for one material (D-141): write the solving like on paper. A line
 * with a calculation shows its answer on the right; `name = …` names a value for later lines.
 * Saved per material and per person; only its owner sees it.
 */
export function MaterialNotepad({
  catalogItemId, itemName, book, onClose, tall = false,
}: {
  catalogItemId: string;
  itemName: string;
  book: NoteBook;
  onClose: () => void;
  /** Taller box, for the Cost Catalog dialog. */
  tall?: boolean;
}) {
  const saved = book.get(catalogItemId)?.body ?? "";
  const [text, setText] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [scrollTop, setScrollTop] = useState(0);
  const area = useRef<HTMLTextAreaElement>(null);
  const lines = useMemo(() => evaluateNotepad(text), [text]);
  const dirty = text !== saved;

  async function save() {
    setBusy(true);
    await book.save(catalogItemId, text);
    setBusy(false);
  }
  function close() {
    if (dirty && !window.confirm("Close without saving your notepad changes?")) return;
    onClose();
  }
  function onKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    // Enter makes a new line here; it must not submit the form around the notepad.
    if (event.key === "Enter") event.stopPropagation();
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      if (dirty && !busy) void save();
    }
  }

  return (
    <div className="grid gap-2 rounded-lg border bg-card p-3" onKeyDown={(event) => { if (event.key === "Enter") event.stopPropagation(); }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm font-semibold"><NotebookPen className="size-4" aria-hidden /> Notepad · {itemName}</p>
        <span className="text-xs text-muted-foreground" aria-live="polite">{dirty ? "Unsaved changes" : saved ? "Saved" : "Only you see this"}</span>
      </div>
      <div className={cn("relative flex overflow-hidden rounded-md border bg-background font-mono text-sm leading-6 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30", tall ? "h-80" : "h-48")}>
        <textarea ref={area} aria-label={`Notepad for ${itemName}`} wrap="off" spellCheck={false} maxLength={20000}
          className="h-full min-w-0 flex-1 resize-none overflow-auto bg-transparent px-3 py-2 whitespace-pre outline-none placeholder:text-muted-foreground"
          placeholder={EXAMPLE} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKeyDown}
          onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)} />
        {/* Answers, one per line, kept level with the text as it scrolls. */}
        <div aria-hidden className="w-32 shrink-0 overflow-hidden border-l bg-muted/40 px-3 py-2 text-right text-primary tabular-nums">
          <div style={{ transform: `translateY(${-scrollTop}px)` }}>
            {lines.map((line, index) => (
              <div key={index} className="h-6 truncate">{line.value === null ? "" : `= ${formatNoteValue(line.value)}`}</div>
            ))}
          </div>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Write your solving like on paper. A line with a calculation shows its answer; <code>area = 834.2</code> names a value you can
        use below. Understands + − * / ^ ( ), 60x60, 5% and 1,039.26; <code>{"//"}</code> starts a comment. Ctrl+S (⌘S) saves.
      </p>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={close}>Close</Button>
        <Button type="button" size="sm" onClick={save} loading={busy} disabled={!dirty}>Save notepad</Button>
      </div>
    </div>
  );
}
