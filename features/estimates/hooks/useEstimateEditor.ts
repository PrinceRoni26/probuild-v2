"use client";

import { useState } from "react";
import { discardEstimateAction, saveEstimateAction, submitEstimateAction } from "@/actions/estimates";
import { useRunAction } from "@/components/app/useRunAction";
import { useConfirm } from "@/components/app/useConfirm";
import {
  blankBoqItem, blankLine, draftFromBoq, draftTotalCents, type DraftBoqItem, type DraftLine,
} from "@/features/estimates/utils/estimateLines";
import type { CatalogItemRow, CostCategory } from "@/types/app";
import type { EstimateWithItems } from "@/features/projects/server/getProjectWorkspace";

export function useEstimateEditor(projectId: string, estimate: EstimateWithItems | null, seed: EstimateWithItems | null) {
  const source = estimate ?? seed;
  const [boq, setBoq] = useState<DraftBoqItem[]>(() => (source?.boq.length ? draftFromBoq(source.boq) : [blankBoqItem(1)]));
  const [notes, setNotes] = useState(estimate?.notes ?? "");
  const [dirty, setDirty] = useState(!estimate);
  const { pending, run, isRunning } = useRunAction();
  const { confirm, confirmDialog } = useConfirm();

  function change(next: DraftBoqItem[]) {
    setBoq(next);
    setDirty(true);
  }
  const mapItem = (key: string, fn: (item: DraftBoqItem) => DraftBoqItem) =>
    change(boq.map((item) => (item.key === key ? fn(item) : item)));

  const editor = {
    updateItem: (key: string, patch: Partial<Omit<DraftBoqItem, "lines">>) => mapItem(key, (item) => ({ ...item, ...patch })),
    addItem: () => change([...boq, blankBoqItem(boq.length + 1)]),
    removeItem: (key: string) => change(boq.filter((item) => item.key !== key)),
    moveItem: (key: string, direction: -1 | 1) => {
      const index = boq.findIndex((item) => item.key === key);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= boq.length) return;
      const next = [...boq];
      [next[index], next[target]] = [next[target], next[index]];
      change(next);
    },
    addLine: (key: string, category?: CostCategory) => mapItem(key, (item) => ({ ...item, lines: [...item.lines, blankLine(category)] })),
    updateLine: (key: string, lineKey: string, patch: Partial<DraftLine>) =>
      mapItem(key, (item) => ({ ...item, lines: item.lines.map((line) => (line.key === lineKey ? { ...line, ...patch } : line)) })),
    removeLine: (key: string, lineKey: string) =>
      mapItem(key, (item) => ({ ...item, lines: item.lines.filter((line) => line.key !== lineKey) })),
    // Picking a catalog item fills the line, but a price the engineer already typed is kept (D-052).
    applyCatalogItem: (key: string, lineKey: string, catalogItem: CatalogItemRow) => {
      const line = boq.find((item) => item.key === key)?.lines.find((entry) => entry.key === lineKey);
      editor.updateLine(key, lineKey, {
        catalogItemId: catalogItem.id, description: catalogItem.name, category: catalogItem.category,
        unit: catalogItem.unit, unitCost: line?.unitCost.trim() ? line.unitCost : Number(catalogItem.unit_cost).toFixed(2),
      });
    },
  };

  /** Saves the draft; resolves to the estimate's id, or null if it failed. */
  async function save(): Promise<string | null> {
    let savedId: string | null = null;
    const ok = await run(
      () =>
        saveEstimateAction({
          projectId,
          estimateId: estimate?.id ?? null,
          version: estimate?.version ?? null,
          notes,
          boq: boq.map((item) => ({
            itemNo: item.itemNo, scope: item.scope, quantity: item.quantity, unit: item.unit, notes: item.notes,
            lines: item.lines.map((line) => ({
              description: line.description, category: line.category, unit: line.unit, quantity: line.quantity,
              unitCost: line.unitCost, catalogItemId: line.catalogItemId, subcontractorName: line.subcontractorName,
              quoteRef: line.quoteRef, notes: line.notes,
            })),
          })),
        }),
      { success: "Estimate saved.", onSuccess: (data) => { savedId = data.estimateId; setDirty(false); }, key: "save" },
    );
    return ok ? savedId : null;
  }

  async function submit() {
    if (!estimate) return;
    const ok = await confirm({
      title: "Submit this estimate to the CEO?",
      description: "You cannot edit it while it is under review. You can withdraw it before the CEO reviews it.",
      confirmLabel: "Submit to CEO",
    });
    if (!ok) return;
    run(() => submitEstimateAction({ id: estimate.id, version: estimate.version }), { success: "Estimate submitted to the CEO.", key: "submit" });
  }

  async function discard() {
    if (!estimate) return;
    const ok = await confirm({
      title: "Discard this draft?",
      description: "It is kept in history but no longer used.",
      confirmLabel: "Discard draft",
      destructive: true,
    });
    if (!ok) return;
    run(() => discardEstimateAction({ id: estimate.id, version: estimate.version }), { success: "Draft discarded.", key: "discard" });
  }

  return {
    boq, notes, dirty, pending, isRunning, totalCents: draftTotalCents(boq),
    setNotes: (value: string) => { setNotes(value); setDirty(true); },
    ...editor, save, submit, discard, confirm, confirmDialog,
  };
}

export type EstimateEditorApi = ReturnType<typeof useEstimateEditor>;
