"use client";

import { useState } from "react";
import { toast } from "sonner";
import { discardEstimateAction, submitEstimateAction } from "@/actions/estimates";
import { useRunAction } from "@/components/app/useRunAction";
import { useConfirm } from "@/components/app/useConfirm";
import {
  blankBoqItem, blankLine, draftFromBoq, draftTotalCents, newKey, toRoman, type DraftBoqItem, type DraftLine,
} from "@/features/estimates/utils/estimateLines";
import { useEstimateAutosave } from "@/features/estimates/hooks/useEstimateAutosave";
import { draftQuote, type DraftQuote } from "@/features/estimates/utils/quotation";
import type { EstimateWithItems } from "@/features/projects/server/getProjectWorkspace";

export function useEstimateEditor(projectId: string, estimate: EstimateWithItems | null, seed: EstimateWithItems | null, practice = false) {
  const startBoq = () => {
    const source = estimate ?? seed;
    return source?.boq.length ? draftFromBoq(source.boq) : [];
  };
  const [boq, setBoq] = useState<DraftBoqItem[]>(startBoq);
  const [notes, setNotes] = useState(estimate?.notes ?? "");
  const [quote, setQuote] = useState<DraftQuote>(() => draftQuote(estimate ?? seed));
  const { pending, run, isRunning } = useRunAction();
  const { confirm, confirmDialog } = useConfirm();
  const autosave = useEstimateAutosave({ projectId, estimate, boq, notes, quote });

  function change(next: DraftBoqItem[]) {
    setBoq(next);
    autosave.touch();
  }
  const mapItem = (key: string, fn: (item: DraftBoqItem) => DraftBoqItem) =>
    change(boq.map((item) => (item.key === key ? fn(item) : item)));

  const editor = {
    updateItem: (key: string, patch: Partial<Omit<DraftBoqItem, "lines">>) => mapItem(key, (item) => ({ ...item, ...patch })),
    /** Appends a BOQ item; returns its key (D-057: added from a dialog). */
    addItem: (values: Pick<DraftBoqItem, "itemNo" | "scope" | "quantity" | "unit">) => {
      const item = { ...blankBoqItem(boq.length + 1), ...values };
      change([...boq, item]);
      return item.key;
    },
    /** Deletes a BOQ item (after the confirm) and offers "Undo" for a few seconds (D-076). */
    removeItem: (key: string) => {
      const index = boq.findIndex((item) => item.key === key);
      if (index < 0) return;
      const removed = boq[index];
      change(boq.filter((item) => item.key !== key));
      toast(`Deleted BOQ ${removed.itemNo} · ${removed.scope}`, {
        id: `deleted-boq-${key}`,
        duration: 6000,
        action: {
          label: "Undo",
          onClick: () => {
            setBoq((current) => {
              if (current.some((item) => item.key === key)) return current;
              const next = [...current];
              next.splice(Math.min(index, next.length), 0, removed);
              return next;
            });
            autosave.touch();
          },
        },
      });
    },
    moveItem: (key: string, direction: -1 | 1) => {
      const index = boq.findIndex((item) => item.key === key);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= boq.length) return;
      const next = [...boq];
      [next[index], next[target]] = [next[target], next[index]];
      change(next);
    },
    /** Adds a filled line from the material picker (D-055). The unit cost may differ from the catalog. */
    addPickedLine: (key: string, values: Pick<DraftLine, "catalogItemId" | "description" | "category" | "unit" | "quantity" | "unitCost" | "location">) =>
      mapItem(key, (item) => ({ ...item, lines: [...item.lines, { ...blankLine(values.category, values.location), ...values }] })),
    updateLine: (key: string, lineKey: string, patch: Partial<DraftLine>) =>
      mapItem(key, (item) => ({ ...item, lines: item.lines.map((line) => (line.key === lineKey ? { ...line, ...patch } : line)) })),
    /** Deletes a line at once and offers "Undo" for a few seconds (D-065). */
    removeLine: (key: string, lineKey: string) => {
      const item = boq.find((entry) => entry.key === key);
      const index = item?.lines.findIndex((line) => line.key === lineKey) ?? -1;
      if (!item || index < 0) return;
      const removed = item.lines[index];
      mapItem(key, (entry) => ({ ...entry, lines: entry.lines.filter((line) => line.key !== lineKey) }));
      toast(`Deleted ${removed.description}`, {
        id: `deleted-${lineKey}`,
        duration: 6000,
        action: {
          label: "Undo",
          onClick: () => {
            setBoq((current) => current.map((entry) => {
              if (entry.key !== key || entry.lines.some((line) => line.key === lineKey)) return entry;
              const lines = [...entry.lines];
              lines.splice(Math.min(index, lines.length), 0, removed);
              return { ...entry, lines };
            }));
            autosave.touch();
          },
        },
      });
    },
    /** Copies a BOQ item and its lines right below it; returns the copy's key (D-065). */
    duplicateItem: (key: string) => {
      const index = boq.findIndex((item) => item.key === key);
      if (index < 0) return null;
      const source = boq[index];
      const copy: DraftBoqItem = {
        ...source, key: newKey("boq"), itemNo: toRoman(boq.length + 1), scope: `${source.scope} (copy)`.slice(0, 300),
        lines: source.lines.map((line) => ({ ...line, key: newKey("line") })),
      };
      change([...boq.slice(0, index + 1), copy, ...boq.slice(index + 1)]);
      return copy.key;
    },
  };

  /** Saves any pending changes first, then asks to submit (no separate "Save draft" step, D-058). */
  async function submit() {
    const saved = await autosave.saveNow({ force: true });
    const target = autosave.target();
    if (!saved || !target) {
      toast.error("Finish the highlighted fields first: every line needs a quantity and unit cost.", { id: "estimate-submit" });
      return;
    }
    const ok = await confirm({
      title: practice ? "Submit this practice estimate?" : "Submit this estimate to the CEO?",
      description: practice
        ? "This is practice: nothing is sent to the CEO. You will see what happens while an estimate is under review."
        : "You cannot edit it while it is under review. You can withdraw it before the CEO reviews it.",
      confirmLabel: "Submit to CEO",
    });
    if (!ok) return;
    const latest = autosave.target() ?? target;
    run(() => submitEstimateAction({ id: latest.id, version: latest.version }), { success: practice ? "Practice estimate submitted. Nothing was sent to the CEO." : "Estimate submitted to the CEO.", key: "submit" });
  }

  async function discard() {
    await autosave.saveNow();
    const target = autosave.target();
    if (!target) return;
    const ok = await confirm({
      title: "Discard this draft?",
      description: "It is kept in history but no longer used.",
      confirmLabel: "Discard draft",
      destructive: true,
    });
    if (!ok) return;
    run(() => discardEstimateAction({ id: target.id, version: target.version }), {
      success: "Draft discarded.", key: "discard",
      onSuccess: () => {
        setBoq(seed?.boq.length ? draftFromBoq(seed.boq) : []);
        setNotes("");
        setQuote(draftQuote(seed));
        autosave.reset();
      },
    });
  }

  return {
    boq, notes, quote, pending, isRunning, totalCents: draftTotalCents(boq),
    saveState: autosave.state, saveError: autosave.error, hasDraft: autosave.hasDraft, retrySave: () => autosave.saveNow({ force: true }),
    /** Saves pending changes only (the CEO's "Done editing", D-131). */
    saveNow: () => autosave.saveNow(),
    /** Saves pending changes; resolves to the saved draft id, or null. */
    saveForDownload: async () => ((await autosave.saveNow()) ? autosave.target()?.id ?? null : null),
    /** The saved draft's id, or null before the first save. */
    draftId: autosave.target()?.id ?? null,
    setNotes: (value: string) => { setNotes(value); autosave.touch(); },
    setQuote: (patch: Partial<DraftQuote>) => { setQuote((current) => ({ ...current, ...patch })); autosave.touch(); },
    ...editor, submit, discard, confirm, confirmDialog,
  };
}

export type EstimateEditorApi = ReturnType<typeof useEstimateEditor>;
