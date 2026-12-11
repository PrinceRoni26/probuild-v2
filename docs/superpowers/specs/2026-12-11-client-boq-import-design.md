# Client format: print the BOQ in the client's own Excel — design

Date: 2026-12-11 · Status: approved by owner (2026-12-11) · Decision: D-150

## Why

Clients send RFQs as their own BOQ Excel (first case: Limketkai "Aklatan"). Estimators build the BOQ in Probuild as
usual, but the client wants the reply **in their own layout**. Today that means retyping our BOQ into their sheet.

## What it does

- **Client format** button in the estimate editor (estimator, draft with BOQ items). Upload the client's .xlsx for this
  project; Probuild finds the header row and the Item no. / Description / Quantity / Unit / Unit cost / Total columns;
  the estimator checks them. The dialog shows which rows are kept and which Probuild fills in.
- **Client Excel / Client PDF** in "Generate PDF" and on the estimate tab (estimator and CEO).

## Export rules

| Part of their sheet | What happens |
|---|---|
| Rows 1 … header row (logo, title, subject, notes, headings) | Kept as is |
| Their table rows | Replaced by our BOQ items (look of their first priced row) and each item's lines (look of their first unpriced row) |
| Item rows | Item no., scope, qty, unit, unit cost = quotation selling price (direct + CP + OCM), total = QTY × COST (formula if theirs was) |
| Line rows | `<item no>.a`, `.b` …; description, qty, unit; no prices (like Aklatan's material rows) |
| Their summary (down to GRAND TOTAL) | Replaced by our totals in the look of their summary rows: TOTAL PROJECT COST, LESS: DISCOUNT (if any), VAT x% (INCLUDED) (if any), GRAND TOTAL label as on the BOQ PDF |
| Rows after it (signatures) | Kept, same gaps |
| Print area | Adjusted to the new last row |

The PDF is drawn by Probuild from that workbook (their columns and widths, bold rows, table borders, page numbers; no
logo). Drafts: " - DRAFT" in the file name, no watermark (D-075).

## Approaches considered

1. **Fill the client's own workbook in place (chosen)**: keeps their logo, fonts, colours, merged cells and notes.
2. Rebuild a new workbook in their column order: loses their look. Rejected.
3. LibreOffice conversion for an exact PDF: not available on Vercel. Rejected; the estimator can open the Excel and
   Save as PDF for a pixel-exact copy.

## Not in scope

Importing the client's rows into the estimate; saved formats across projects; PDF uploads.

## Code

`features/estimates/utils/clientBoq/` (detect, layout, exportData, types, tests), `features/estimates/server/clientBoq{Grid,Excel,Pdf}.ts`,
`actions/clientBoq.ts`, `features/estimates/components/ClientFormatDialog.tsx` + `ClientBoqMapStep.tsx`,
`features/estimates/hooks/useClientFormat{,Attach}.ts`, route `app/(app)/projects/[projectId]/client-boq/route.ts`.
