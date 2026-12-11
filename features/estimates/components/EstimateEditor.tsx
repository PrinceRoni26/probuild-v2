"use client";

import { toast } from "sonner";
import { useEffect, useState } from "react";
import { AlertCircle, Check, CloudUpload, FileDown, ListPlus, Loader2, Percent, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/app/FormField";
import { EmptyState, Notice } from "@/components/app/PageHeader";
import { formatPeso } from "@/lib/money";
import { BoqSection } from "@/features/estimates/components/BoqSection";
import { BoqItemDialog, type BoqItemValues } from "@/features/estimates/components/BoqItemDialog";
import { MaterialPicker } from "@/features/estimates/components/MaterialPicker";
import { QuotationDialog } from "@/features/estimates/components/QuotationDialog";
import { PricingDialog } from "@/features/estimates/components/PricingDialog";
import type { FormatProject } from "@/features/estimates/hooks/useClientFormat";
import { draftBoqCents, toRoman, usedLocations } from "@/features/estimates/utils/estimateLines";
import { computeQuotation, parseDraftQuote } from "@/features/estimates/utils/quotation";
import { useEstimateEditor } from "@/features/estimates/hooks/useEstimateEditor";
import type { SaveState } from "@/features/estimates/hooks/useEstimateAutosave";
import { useNoteBook } from "@/features/estimates/hooks/useNoteBook";
import { useShortcutLabel } from "@/features/estimates/hooks/useShortcutLabel";
import type { CatalogItemRow, MaterialNoteRow } from "@/types/app";
import type { EstimateWithItems } from "@/features/projects/server/getProjectWorkspace";

type BoqDialog = { key: string | null; values: BoqItemValues };

/**
 * Estimate editor (D-057): one "Add BOQ item" and one "Add material" button for the whole
 * estimate, each opening a dialog. BOQ items show as wide tables; only qty and unit cost are
 * edited in place. The draft saves itself (D-058); the status sits next to the buttons.
 */
export function EstimateEditor({
  projectId, project, preparedByName = null, estimate, seed, catalog, notes, reviewer = false, onDone,
}: {
  projectId: string;
  /** For the client format's Location / Project lines (D-150). */
  project?: FormatProject;
  /** The estimator, printed under "Prepared by" in the client format. */
  preparedByName?: string | null;
  /** The open draft/returned estimate (or, for the CEO, the submitted one), or null to start a new one. */
  estimate: EstimateWithItems | null;
  /** BOQ to start from when revising the approved estimate. */
  seed: EstimateWithItems | null;
  catalog: CatalogItemRow[];
  /** The viewer's own material notepads (D-141). */
  notes: MaterialNoteRow[];
  /** The CEO editing a submitted estimate before deciding (D-131): no submit or discard. */
  reviewer?: boolean;
  /** CEO only: back to the review once everything is saved. */
  onDone?: () => void;
}) {
  const editor = useEstimateEditor(projectId, estimate, seed);
  const noteBook = useNoteBook(notes);
  const [boqDialog, setBoqDialog] = useState<BoqDialog | null>(null);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  // The top "Add material" / Ctrl+K (⌘K) always asks where first; an item's own "Add" uses its last location (D-066).
  const [askWhere, setAskWhere] = useState(true);
  const openPickerFor = (key: string, ask: boolean) => { setAskWhere(ask); setPickerFor(key); };
  const [lastKey, setLastKey] = useState<string | null>(null);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [pricingOpen, setPricingOpen] = useState(false);
  // Last location used per BOQ item, so "Add material" goes straight to the search (D-064).
  const [lastLocation, setLastLocation] = useState<Record<string, string>>({});
  const locationFor = (key: string) => {
    if (key in lastLocation) return lastLocation[key];
    return editor.boq.find((item) => item.key === key)?.lines.at(-1)?.location;
  };
  // BOQ items start folded, showing only their totals; the one being worked on opens (D-062).
  const [openKeys, setOpenKeys] = useState<Set<string>>(() => new Set());
  const toggle = (key: string, force?: boolean) =>
    setOpenKeys((current) => {
      const next = new Set(current);
      if (force ?? !next.has(key)) next.add(key); else next.delete(key);
      return next;
    });
  const allOpen = editor.boq.length > 0 && editor.boq.every((item) => openKeys.has(item.key));
  // The PDF opens through a plain link (D-072): Safari leaves a tab blank when a script sends it
  // somewhere after waiting for a save. The link is ready once everything is saved.
  const pdfHref = editor.draftId && editor.saveState === "saved" ? `/projects/${projectId}/estimate-pdf?estimate=${editor.draftId}` : null;
  function openQuote() {
    setQuoteOpen(true);
    void editor.retrySave();
  }
  const hasBoq = editor.boq.length > 0;
  const [finishing, setFinishing] = useState(false);
  async function finish() {
    setFinishing(true);
    const saved = await editor.saveNow();
    setFinishing(false);
    if (saved) onDone?.();
    else toast.error("Fix the highlighted fields first: every line needs a quantity and unit cost.", { id: "estimate-done" });
  }
  const targetKey = (editor.boq.find((item) => item.key === lastKey) ?? editor.boq.at(-1))?.key ?? null;

  const openBoqDialog = () =>
    setBoqDialog({ key: null, values: { itemNo: toRoman(editor.boq.length + 1), scope: "", quantity: "1", unit: "lot" } });
  const openPicker = () => (targetKey ? openPickerFor(targetKey, true) : openBoqDialog());

  // Ctrl+K (Windows) or ⌘K (Mac) opens "Add material" (D-055, D-138). Not with Shift or Alt
  // (AltGr on some Windows keyboards is Ctrl+Alt), and not while the key is held down.
  const shortcut = useShortcutLabel("K");
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey && !event.repeat && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (targetKey) openPickerFor(targetKey, true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [targetKey]);

  // Direct cost + CP + OCM, as in the Excel's "TOTAL COST ITEM (DIRECT + INDIRECT COST)" (D-061).
  const quoteNumbers = parseDraftQuote(editor.quote);
  const quoteTotals = quoteNumbers
    ? computeQuotation(editor.boq.map((item) => ({ ...item, directCents: draftBoqCents(item) })), quoteNumbers, quoteNumbers.vat)
    : null;
  const vatMode = quoteNumbers?.vat.mode ?? editor.quote.vatMode;

  return (
    <div className="grid gap-4">
      {reviewer ? (
        <Notice>You are editing the submitted estimate. Changes save as you go and stay with the estimate; the estimator sees them. Press <strong>Done editing</strong> to approve or return it.</Notice>
      ) : null}
      {estimate?.status === "returned" && estimate.return_reason ? (
        <Notice tone="danger"><strong>Returned by the CEO:</strong> {estimate.return_reason}</Notice>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" onClick={openBoqDialog}><ListPlus /> Add BOQ item</Button>
        <Button type="button" onClick={openPicker} disabled={!hasBoq}>
          <Plus /> Add material
          {shortcut ? <kbd className="ml-1 rounded border border-current/30 px-1 text-[10px] opacity-80 max-sm:hidden">{shortcut}</kbd> : null}
        </Button>
        <Button type="button" variant="outline" onClick={() => setPricingOpen(true)} disabled={!hasBoq}><Percent /> Edit pricing</Button>
        {hasBoq ? (
          <Button type="button" variant="ghost" size="sm"
            onClick={() => setOpenKeys(allOpen ? new Set() : new Set(editor.boq.map((item) => item.key)))}>
            {allOpen ? "Fold all" : "Open all"}
          </Button>
        ) : null}
        {hasBoq || editor.hasDraft ? (
          <span className="ml-auto"><SaveStatus state={editor.saveState} error={editor.saveError} onRetry={() => void editor.retrySave()} /></span>
        ) : null}
      </div>

      <div className="grid gap-4">
        {hasBoq ? editor.boq.map((item) => (
          <BoqSection key={item.key} item={item} editor={editor} notes={noteBook} open={openKeys.has(item.key)} onToggle={() => toggle(item.key)}
            onAddMaterial={() => { setLastKey(item.key); openPickerFor(item.key, false); }}
            onCopy={async () => {
              const ok = await editor.confirm({
                title: `Duplicate ${item.scope || `BOQ ${item.itemNo}`}?`,
                description: `A copy with all ${item.lines.length} ${item.lines.length === 1 ? "line" : "lines"} is added right below it.`,
                confirmLabel: "Duplicate",
              });
              if (!ok) return;
              const key = editor.duplicateItem(item.key);
              if (!key) return;
              setLastKey(key);
              setLastLocation((current) => (item.key in current ? { ...current, [key]: current[item.key] } : current));
              toggle(key, true);
              toast.success(`Duplicated ${item.scope}. Use Edit to rename it and set its quantity.`);
            }}
            onEdit={() => setBoqDialog({ key: item.key, values: { itemNo: item.itemNo, scope: item.scope, quantity: item.quantity, unit: item.unit } })} />
        )) : (
          <EmptyState title="No BOQ items yet.">Start with <strong>Add BOQ item</strong>, e.g. Flooring works · 834.2 sqm.</EmptyState>
        )}
      </div>

      {reviewer ? null : (
        <FormField label="Notes for the CEO (optional)" htmlFor="estimate-notes">
          <Textarea id="estimate-notes" value={editor.notes} maxLength={2000} onChange={(e) => editor.setNotes(e.target.value)} />
        </FormField>
      )}

      {/* Sticky from tablet up; on phones it sits at the end instead of covering a quarter of the screen. */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background/95 p-3 shadow-sm backdrop-blur sm:sticky sm:bottom-2">
        {/* Total with CP + OCM (+ VAT), less the discount, like the quotation's grand total (D-078). */}
        <div className="flex flex-wrap items-end gap-x-6 gap-y-1">
          <div>
            <p className="text-xs text-muted-foreground">
              Total project cost (with {editor.quote.indirect1Pct || 0}% {editor.quote.indirect1Label} + {editor.quote.indirect2Pct || 0}% {editor.quote.indirect2Label}
              {editor.quote.indirect3Applied ? ` + ${editor.quote.indirect3Pct || 0}% ${editor.quote.indirect3Label}` : ""})
            </p>
            <p className={`tabular-nums ${quoteNumbers?.discountCents ? "text-sm font-medium" : "text-lg font-semibold"}`}>
              {formatPeso(quoteTotals ? quoteTotals.projectCents : editor.totalCents)}
            </p>
            <p className="text-xs text-muted-foreground tabular-nums">Cost budget (direct) {formatPeso(editor.totalCents)}</p>
          </div>
          {quoteTotals && quoteNumbers?.discountCents ? (
            <>
              <div>
                <p className="text-xs text-muted-foreground">Less discount</p>
                <p className="text-sm font-medium text-danger tabular-nums">−{formatPeso(quoteNumbers.discountCents)}</p>
                <p className="text-xs">&nbsp;</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Grand total ({vatMode === "exclusive" ? "VAT exclusive" : vatMode === "inclusive" ? "VAT inclusive" : "no VAT"})</p>
                <p className="text-lg font-semibold tabular-nums">{formatPeso(quoteTotals.grandCents)}</p>
                <p className="text-xs">&nbsp;</p>
              </div>
            </>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {reviewer ? (
            <Button disabled={editor.saveState === "saving"} loading={finishing} onClick={finish}>Done editing</Button>
          ) : (
            <>
              {hasBoq ? (
                <Button variant="outline" disabled={editor.pending} onClick={openQuote}><FileDown /> Generate PDF</Button>
              ) : null}
              {editor.hasDraft ? <Button variant="ghost" onClick={editor.discard} loading={editor.isRunning("discard")} disabled={editor.pending}>Discard draft</Button> : null}
              <Button onClick={editor.submit} loading={editor.isRunning("submit")}
                disabled={editor.pending || !hasBoq || editor.saveState === "saving"}>
                Submit to CEO
              </Button>
            </>
          )}
        </div>
      </div>

      {boqDialog ? (
        <BoqItemDialog initial={boqDialog.values} isNew={!boqDialog.key} onClose={() => setBoqDialog(null)}
          onSave={(values) => {
            if (boqDialog.key) {
              editor.updateItem(boqDialog.key, values);
              toast.success(`Saved BOQ ${values.itemNo} · ${values.scope}.`);
            } else {
              toast.success(`Added BOQ ${values.itemNo} · ${values.scope}.`);
              // A new BOQ item goes straight on to its materials (D-064).
              const key = editor.addItem(values);
              setLastKey(key);
              toggle(key, true);
              openPickerFor(key, false);
            }
          }} />
      ) : null}
      {pickerFor ? (
        <MaterialPicker boq={editor.boq} initialBoqKey={pickerFor} initialLocation={askWhere ? undefined : locationFor(pickerFor)} catalog={catalog} locations={usedLocations(editor.boq)}
          canSaveToCatalog onClose={() => setPickerFor(null)} notes={noteBook}
          usedIds={editor.boq.flatMap((item) => item.lines.map((line) => line.catalogItemId)).filter((id): id is string => Boolean(id))}
          onAdd={(boqKey, line) => {
            editor.addPickedLine(boqKey, line);
            setLastKey(boqKey);
            setLastLocation((current) => ({ ...current, [boqKey]: line.location }));
            toggle(boqKey, true);
          }} />
      ) : null}
      {quoteOpen ? (
        <QuotationDialog editor={editor} pdfHref={pdfHref} onClose={() => setQuoteOpen(false)}
          clientBase={pdfHref ? `/projects/${projectId}/client-boq?estimate=${editor.draftId}` : null}
          project={project ?? { name: "", location: null, client: null }} preparedByName={preparedByName} />
      ) : null}
      {pricingOpen ? (
        <PricingDialog editor={editor} onClose={() => setPricingOpen(false)} />
      ) : null}
      {editor.confirmDialog}
    </div>
  );
}

/** Canva-style save status (D-058). */
function SaveStatus({ state, error, onRetry }: { state: SaveState; error: string | null; onRetry: () => void }) {
  const base = "ml-auto inline-flex items-center gap-1.5 text-sm";
  if (state === "saving") return <span className={`${base} text-muted-foreground`} aria-live="polite"><Loader2 className="size-4 animate-spin" aria-hidden /> Saving…</span>;
  if (state === "pending") return <span className={`${base} text-muted-foreground`} aria-live="polite"><CloudUpload className="size-4" aria-hidden /> Unsaved changes</span>;
  if (state === "incomplete") {
    return <span className={`${base} text-muted-foreground`} aria-live="polite"><AlertCircle className="size-4" aria-hidden /> Fill in every quantity and unit cost to save</span>;
  }
  if (state === "error") {
    return (
      <span className={`${base} text-danger`} aria-live="polite" title={error ?? undefined}>
        <AlertCircle className="size-4" aria-hidden /> Couldn&apos;t save
        <button type="button" className="font-medium underline underline-offset-2" onClick={onRetry}>Retry</button>
      </span>
    );
  }
  return <span className={`${base} text-muted-foreground`} aria-live="polite"><Check className="size-4" aria-hidden /> All changes saved</span>;
}
