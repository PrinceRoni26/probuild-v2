> **Superseded (2026-12-11):** the owner changed the feature to printing Probuild's BOQ in the client's format, without importing. See the design doc and D-150 for what was built.

# Client BOQ Import and Export Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** "Import client BOQ" in the estimate editor, plus "Client Excel" and "Client PDF" exports that fill the client's own format with our selling prices.

**Architecture:** One adaptive importer. The server reads the uploaded .xlsx into a plain grid (exceljs); pure helpers detect the header, guess columns, build BOQ items/lines and match saved templates; the editor receives ordinary `DraftBoqItem[]` and the existing autosave stores them. The original file + mapping is stored as an `estimate_files` row of kind `client_boq`, linked from `estimates.client_boq_file_id`. Exports reopen that file, write `computeQuotation` unit costs into the mapped COST cells (Excel) or draw the same grid with pdf-lib (PDF).

**Tech Stack:** Next.js 16 server actions + route handlers, Supabase RPCs, exceljs 4.4 (already a dependency), pdf-lib (already), zod, node:test via tsx.

**Spec:** `docs/superpowers/specs/2026-12-11-client-boq-import-design.md`

## Global Constraints

- Every write: server action → one RPC (`security definer`, `set search_path = public`, execute granted to `authenticated` only, audit row). CLAUDE.md rules.
- Components/hooks < 250 lines target, 500 hard.
- .xlsx only, ≤ 10 MB (10485760 bytes, the `estimate_files` limit).
- BOQ item no. ≤ 20 chars, scope ≤ 300, line description ≤ 300, unit ≤ 40, quantity > 0 (numeric 14,2).
- Price written = `computeQuotation(...).rows[i].unitCents` (direct + CP + OCM).
- Imported lines: category `materials`, unit cost `0`, note `Client BOQ – owner-supplied`.
- Import only when the editor has 0 BOQ items. No watermark in any export (D-075); drafts get " - DRAFT" in the file name.
- Discount and VAT rows only when not zero.

## Review Focus

1. Item numbers stored as numbers in Excel (`3.1`, `3.10`) — must be read as displayed text; test `3.10` stays `3.10`.
2. Priced row nested under another priced row (Limketkai `3.1.g` under `3.1`) — must become its own BOQ item; test.
3. Cost cell with junk text (`"."` on row 47) — treated as no price, not a crash; test.
4. BOQ item added in Probuild that isn't in the client file, or a renumbered one — export still succeeds and reports it; test in filler.
5. Client TOTAL cell that is a plain number, not a formula — filler writes the amount; test.

---

### Task 1: Database + types
**Files:** Create `supabase/migrations/20261211000001_client_boq_import.sql`; modify `types/database.ts`.
- [ ] `alter type estimate_file_kind add value 'client_boq'`; `estimate_files.client_map jsonb`; `estimates.client_boq_file_id uuid references estimate_files(id)`.
- [ ] Table `client_boq_templates(id, name text 1..120 unique among active, header_signature text[], mapping jsonb, is_active bool default true, created_by, created_at, updated_at)`; RLS select for ceo/engineer roles.
- [ ] RPC `record_client_boq_file(p_estimate_id, p_file_name, p_storage_path, p_mime_type, p_file_size, p_client_map) returns uuid`: `lock_editable_estimate`, path prefix check, marks earlier client_boq rows removed, inserts, sets `estimates.client_boq_file_id`, audit.
- [ ] RPC `save_client_boq_template(p_name, p_header_signature, p_mapping) returns uuid`: `require_role('engineer')`; same name (case-insensitive, active) → update, else insert; audit.
- [ ] Hand-edit `types/database.ts` for the above. Verify: `npm run typecheck` passes.

### Task 2: Pure helpers + tests
**Files:** Create `features/estimates/utils/clientBoq/{types,detect,tree,template,draft}.ts`, `features/estimates/utils/clientBoq/clientBoq.test.ts`, fixture `scripts/demo-data/limketkai-aklatan-rfq.xlsx`.
**Interfaces (produces):**
- `GridCell = { text: string; num: number | null; bold: boolean; formula: boolean }`; `Grid = { sheet: string; rows: (GridCell | null)[][]; colWidths: number[] }` (row/col 1-based via index+1).
- `ColumnMap = { itemNo: number; description: number; quantity: number; unit: number; cost: number; total: number | null }`
- `RowRule = { kind: "priced" } | { kind: "level"; level: number } | { kind: "all" }`
- `ClientMapping = { headerRow: number; columns: ColumnMap; rule: RowRule }`; `ClientMap = ClientMapping & { sheet: string; rows: Record<string, number>; grandTotalRow: number | null }`
- `detectHeader(grid): number | null`, `guessColumns(grid, headerRow): Partial<ColumnMap>`, `headerSignature(grid, headerRow): string[]`, `matchTemplate(signature, templates): T | null`
- `buildTree(grid, mapping, overrides?: Record<number, "item" | "line" | "skip">): { items: ImportItem[]; orphans: ImportLine[]; warnings: string[] }`; `ImportItem = { row; itemNo; scope; quantity; unit; lines: ImportLine[] }`, `ImportLine = { row; description; quantity; unit }`
- `findGrandTotalRow(grid, mapping, lastItemRow): number | null`
- `toDraftBoq(items): DraftBoqItem[]`
- [ ] Tests (Limketkai fixture read through Task 3's `readGrid`): header row 45; columns itemNo=B, description=C, quantity=D, unit=F, cost=G, total=H; BOQ items include `1`, `3.1`, `3.1.g`, `3.2`; `3.1` has 6 lines (CHB…Consumables), `3.1.g` has 6; no item number ends `.1` where the sheet shows `.10`; row 47 "." cost → 1.1 is a line; synthetic grid: `3.10` text kept; qty 0 row skipped with warning; missing unit → `lot` + warning.
- [ ] Run `npx tsx --test features/estimates/utils/clientBoq/clientBoq.test.ts` → pass.

### Task 3: Grid reader
**Files:** Create `features/estimates/server/clientBoqGrid.ts`.
- [ ] `readGrid(bytes: ArrayBuffer | Buffer, sheetName?: string): Promise<{ sheets: string[]; grid: Grid }>` — cell text = exceljs `cell.text` (displayed), `num` from value/result, bold from font, formula flag; rows trimmed to the last non-empty row; at most 2000 rows × 30 cols.

### Task 4: Server actions
**Files:** Create `actions/clientBoq.ts`; modify `lib/supabase/storage.ts` (add `downloadPrivateFile(bucket, path): Promise<Buffer>`).
- [ ] `readClientBoqAction(form: FormData{file, sheet?})` → `{ sheets, grid, templates }` (type/size check, estimators only).
- [ ] `attachClientBoqAction(form: FormData{file, estimateId, clientMap JSON, templateName?})` → uploads to `estimate-files` at `<projectId>/<estimateId>/client-boq-<uuid>-<name>`, calls `record_client_boq_file` (removes the object on failure), then `save_client_boq_template` when a name is given.

### Task 5: Import dialog + editor
**Files:** Create `features/estimates/components/ClientBoqImportDialog.tsx`, `ClientBoqMapStep.tsx`, `ClientBoqReviewStep.tsx`; modify `useEstimateEditor.ts` (`importItems(items: DraftBoqItem[])`), `EstimateEditor.tsx` (button when `!hasBoq && !reviewer`).
- [ ] Steps: Upload → Map (skipped when a template matched, "Change mapping") → Review (tree, warnings, per-row toggle, "Save as template" + name) → Import: `editor.importItems`, `await editor.saveForDownload()`, `attachClientBoqAction`. On attach failure: toast error, items stay.

### Task 6: Exports
**Files:** Create `features/estimates/server/clientBoqExcel.ts`, `clientBoqPdf.ts`, `app/(app)/projects/[projectId]/client-boq/route.ts`; modify `QuotationDialog.tsx`, `EstimateTab.tsx`, `EstimateEditor.tsx` (pass `clientBoq` flag).
- [ ] `fillClientWorkbook(bytes, map, prices: { itemNo; unitCents; amountCents }[], extra: { discountCents; vatCents; vatRate; grandCents; grandLabel }): Promise<{ bytes: Buffer; missing: string[]; unmatchedRows: number[] }>` — write cost; total only if not formula; insert discount/VAT/grand rows under `grandTotalRow` (or last item row) copying its style; `calcProperties.fullCalcOnLoad = true`.
- [ ] Test: fill Limketkai with prices → reread: G49 = unit price, H49 still formula, extra rows present when discount > 0, `missing` lists an item no. not in the map.
- [ ] `buildClientBoqPdf(grid, map, prices, extra): Promise<Uint8Array>` — rows above header as text, table in client columns (widths ∝ colWidths), bold rows, landscape if > 7 columns.
- [ ] Route `GET ?estimate=&format=xlsx|pdf[&download=1]`: CEO + estimators, RLS reads, file via `downloadPrivateFile`, `X-Client-Boq-Missing` header for missing items.
- [ ] Links: "Client Excel" / "Client PDF" in QuotationDialog footer and EstimateTab PdfLinks when `estimate.client_boq_file_id`.

### Task 7: Decision + verification
- [ ] `docs/spec/decisions.md` D-150 (supersedes "BOQ/BOM upload not in first build" for client BOQs; client numbering kept for imported estimates).
- [ ] `npm run typecheck`, `npm run lint`, tests pass. Manual test script in the handoff: run migration, new project "Aklatan – Limketkai (test)", import, price, export both; VACK shows no import button.
