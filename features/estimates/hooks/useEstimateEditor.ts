"use client";

import { useState } from "react";
import { discardEstimateAction, saveEstimateAction, submitEstimateAction } from "@/actions/estimates";
import { useRunAction } from "@/components/app/useRunAction";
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
  const { pending, run } = useRunAction();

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
    applyCatalogItem: (key: string, lineKey: string, catalogItem: CatalogItemRow) =>
      editor.updateLine(key, lineKey, {
        catalogItemId: catalogItem.id, description: catalogItem.name, category: catalogItem.category,
        unit: catalogItem.unit, unitCost: Number(catalogItem.unit_cost).toFixed(2),
      }),
  };

  function save() {
    return run(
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
      { success: "Estimate saved.", onSuccess: () => setDirty(false) },
    );
  }

  function submit() {
    if (!estimate) return;
    if (!window.confirm("Submit this estimate to the CEO? You cannot edit it while it is under review.")) return;
    run(() => submitEstimateAction({ id: estimate.id, version: estimate.version }), { success: "Estimate submitted to the CEO." });
  }

  function discard() {
    if (!estimate) return;
    if (!window.confirm("Discard this draft? It is kept in history but no longer used.")) return;
    run(() => discardEstimateAction({ id: estimate.id, version: estimate.version }), { success: "Draft discarded." });
  }

  return {
    boq, notes, dirty, pending, totalCents: draftTotalCents(boq),
    setNotes: (value: string) => { setNotes(value); setDirty(true); },
    ...editor, save, submit, discard,
  };
}

export type EstimateEditorApi = ReturnType<typeof useEstimateEditor>;
