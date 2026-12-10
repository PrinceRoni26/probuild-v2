"use client";

import { useState } from "react";
import { toast } from "sonner";
import { deleteMaterialFormulaAction, saveMaterialFormulaAction } from "@/actions/formulas";
import type { MaterialFormulaRow } from "@/types/app";

/**
 * The viewer's own material formulas (D-133), keyed by catalog item. Saving or deleting one
 * updates this list in place, so the open "Add material" dialog keeps its state.
 */
export function useFormulaBook(initial: MaterialFormulaRow[]) {
  const [formulas, setFormulas] = useState(() => new Map(initial.map((formula) => [formula.catalog_item_id, formula])));

  async function save(catalogItemId: string, inputs: string[], expression: string) {
    const current = formulas.get(catalogItemId);
    const result = await saveMaterialFormulaAction({
      id: current?.id ?? null, version: current?.version ?? null, catalogItemId, inputs, expression,
    });
    if (!result.ok) {
      toast.error(result.error);
      return null;
    }
    setFormulas((map) => new Map(map).set(catalogItemId, result.data));
    toast.success("Formula saved.");
    return result.data;
  }

  async function remove(catalogItemId: string) {
    const current = formulas.get(catalogItemId);
    if (!current) return true;
    const result = await deleteMaterialFormulaAction({ id: current.id, version: current.version });
    if (!result.ok) {
      toast.error(result.error);
      return false;
    }
    setFormulas((map) => {
      const next = new Map(map);
      next.delete(catalogItemId);
      return next;
    });
    toast.success("Formula deleted.");
    return true;
  }

  return { get: (catalogItemId: string) => formulas.get(catalogItemId) ?? null, save, remove };
}

export type FormulaBook = ReturnType<typeof useFormulaBook>;
