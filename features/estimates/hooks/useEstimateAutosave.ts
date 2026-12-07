"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { saveEstimateAction } from "@/actions/estimates";
import { parsePesoToCents, parseQuantityToHundredths } from "@/lib/money";
import type { DraftBoqItem } from "@/features/estimates/utils/estimateLines";
import { parseDraftQuote, type DraftQuote } from "@/features/estimates/utils/quotation";
import type { EstimateWithItems } from "@/features/projects/server/getProjectWorkspace";

/** saved: all changes are stored · pending: waiting to save · incomplete: a field still needs a value. */
export type SaveState = "saved" | "pending" | "saving" | "incomplete" | "error";

const AUTOSAVE_DELAY_MS = 1200;

/** True when every BOQ item and line has the values the server needs. */
function isComplete(boq: DraftBoqItem[]) {
  return boq.every((item) =>
    item.scope.trim() && item.unit.trim() && parseQuantityToHundredths(item.quantity)
    && item.lines.every((line) => line.description.trim() && line.unit.trim()
      && parseQuantityToHundredths(line.quantity) && parsePesoToCents(line.unitCost) !== null));
}

function payload(projectId: string, id: string | null, version: number | null, boq: DraftBoqItem[], notes: string, quote: DraftQuote) {
  return {
    projectId, estimateId: id, version, notes, quote,
    boq: boq.map((item) => ({
      itemNo: item.itemNo, scope: item.scope, quantity: item.quantity, unit: item.unit, notes: item.notes,
      lines: item.lines.map((line) => ({
        description: line.description, category: line.category, unit: line.unit, quantity: line.quantity,
        unitCost: line.unitCost, catalogItemId: line.catalogItemId, subcontractorName: line.subcontractorName,
        quoteRef: line.quoteRef, notes: line.notes, location: line.location,
      })),
    })),
  };
}

/**
 * Autosave for the estimate draft (D-058), like Canva: changes are saved about a second after
 * the last edit, before leaving the tab, and before submitting. The editor keeps its state; the
 * saved id and version are tracked here so the page does not need to reload.
 */
export function useEstimateAutosave({
  projectId, estimate, boq, notes, quote,
}: {
  projectId: string;
  estimate: EstimateWithItems | null;
  boq: DraftBoqItem[];
  notes: string;
  quote: DraftQuote;
}) {
  const [rev, setRev] = useState(0);
  const [savedRev, setSavedRev] = useState(0);
  const [state, setState] = useState<SaveState>("saved");
  const [error, setError] = useState<string | null>(null);
  const [hasDraft, setHasDraft] = useState(Boolean(estimate));

  const target = useRef<{ id: string; version: number } | null>(estimate ? { id: estimate.id, version: estimate.version } : null);
  const isDraft = useRef(estimate?.status === "draft");
  const savedRevRef = useRef(0);
  const inFlight = useRef<Promise<boolean> | null>(null);
  const latest = useRef({ boq, notes, quote, rev });
  useEffect(() => { latest.current = { boq, notes, quote, rev }; });

  async function saveNow({ force = false } = {}): Promise<boolean> {
    if (inFlight.current) await inFlight.current;
    const snap = latest.current;
    // A returned estimate, or an unchanged revision copy, is saved as a draft when forced (submit).
    const needsSave = snap.rev !== savedRevRef.current
      || (force && !isDraft.current && (Boolean(target.current) || snap.boq.length > 0));
    if (!needsSave) {
      setState("saved");
      return true;
    }
    if (!isComplete(snap.boq) || !parseDraftQuote(snap.quote)) {
      setState("incomplete");
      return false;
    }
    if (!target.current && snap.boq.length === 0) return true;
    setState("saving");
    const job = (async () => {
      const result = await saveEstimateAction(payload(projectId, target.current?.id ?? null, target.current?.version ?? null, snap.boq, snap.notes, snap.quote));
      if (!result.ok) {
        setError(result.error);
        setState("error");
        toast.error(`Couldn't save: ${result.error}`, { id: "estimate-autosave" });
        return false;
      }
      target.current = { id: result.data.estimateId, version: result.data.version ?? (target.current?.version ?? 0) + 1 };
      isDraft.current = true;
      savedRevRef.current = snap.rev;
      setSavedRev(snap.rev);
      setHasDraft(true);
      setError(null);
      setState(latest.current.rev === snap.rev ? "saved" : "pending");
      return true;
    })();
    inFlight.current = job;
    const ok = await job;
    inFlight.current = null;
    return ok;
  }
  const saveRef = useRef(saveNow);
  useEffect(() => { saveRef.current = saveNow; });

  // Save shortly after the last change.
  useEffect(() => {
    if (rev === savedRev) return;
    const timer = setTimeout(() => void saveRef.current(), AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [rev, savedRev]);

  // Leaving the tab (the editor unmounts): save what is left. Closing the browser: warn.
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (latest.current.rev !== savedRevRef.current || inFlight.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      if (latest.current.rev !== savedRevRef.current) void saveRef.current();
    };
  }, []);

  return {
    state, error, hasDraft, saveNow,
    /** Marks a change; the draft is saved shortly after. */
    touch: () => { setRev((value) => { latest.current.rev = value + 1; return value + 1; }); setState("pending"); },
    /** The saved draft (id and version), or null when nothing is saved yet. */
    target: () => target.current,
    /** After the draft is discarded: start over. */
    reset: () => {
      target.current = null;
      isDraft.current = false;
      savedRevRef.current = latest.current.rev;
      setSavedRev(latest.current.rev);
      setHasDraft(false);
      setState("saved");
    },
  };
}
