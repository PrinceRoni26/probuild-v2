# Construction project lifecycle (as built in the old system)

> **V2 status:** this file documents the **old** system. What V2 does instead is
> recorded in `decisions.md` (D-011 to D-015) and enforced in
> `supabase/migrations/`. The V2 purchase flow is diagrammed at the top of
> `supabase/migrations/20261123000003_purchasing.sql`.

> **V2 purchasing and expenses (D-044 to D-046).** Order statuses are now
> `price_pending → approved → issued → settled` (or `price_returned`, `cancelled`).
> `issued` = the purchaser uploaded the PO (an agreement, not a payment) or a payment was
> recorded (cash with no PO). Deliveries (site engineer) and payments (purchaser or
> Accounting, many per order, never more than the unpaid balance, voided by the CEO only)
> run side by side; the order is `settled` when everything is delivered or closed short
> **and** fully paid. An issued order counts in full as actual cost. Accounting's project
> expenses and company overhead count once the CEO approves them. Tables:
> `purchase_order_pos`, `purchase_payments`, `expenses`, `expense_allocations`. Flow and
> rules: header comments of `supabase/migrations/20261203000002_po_and_payments.sql` and
> `20261203000003_accounting_expenses.sql`. §7–10 and §14 below describe the old system.
>
> **Accounting screens and labor entries (D-048).** A labor entry records the payroll
> period, the **number of workers** and the total; periods of one project may not overlap.
> "Labor not entered yet" expects the 7 days after the project's last labor entry and shows
> once that week has ended. Unpaid POs: issued orders with a balance; due date = the PO's
> balance due date (pay before delivery: the PO date; cash on delivery: "On delivery").
> The CEO's labor card shows workers, cost per worker, the previous period, the labor
> line's plan if approved, and a warning when labor used % is more than 10 points ahead
> of the latest work done %. Migration: `20261204000001_expense_workers.sql`.

This describes what the old code **actually does**, taken from
`supabase/*.sql`, `actions/*.ts`, and `features/*`. Where the code and the docs
disagree, the code wins here and the disagreement is listed in
`decisions.md` → Open questions (marked **[Q-n]** below).

"Old file" references point into `../prodisenyo-probuild`.

## 1. Overview

```text
CEO creates project (planning) ── assigns estimate engineer
        │
Estimate engineer builds estimate from cost catalog ── submits
        │
CEO edits / approves (→ baseline budget) or rejects (→ engineer reopens)
        │
CEO activates project (active) ── assigns site engineer
        │
Site engineer: material requests · progress updates · documents · BOQ/BOM
        │
CEO approves material request → purchase order (draft) for purchaser
        │
Purchaser: supplier + quote → submit → CEO approves → ordered → delivered → received
        │
Received → material receipt + auto expense + budget line actual
        │
Cost tracking: budget vs committed vs actual
```

Actors: **CEO**, **estimate engineer** (EE), **site engineer** (SE),
**purchaser** (P). Admin, payroll, GMEA, and employee roles take no part.

## 2. Projects

Table `projects`. Old files: `projects-schema.sql`,
`construction-project-flow.sql`, `estimate-procurement-workflow.sql`,
`actions/projects.ts`.

Fields: name, location, client_name, subject, lead (text), budget_ceiling
(numeric 14,2, > 0), currency_code (`PHP`), start_date, end_date (end ≥ start),
description, image_url, assigned_estimate_engineer_id, assigned_engineer_id
(site), active_approved_estimate_id, created_by/updated_by, timestamps.

### Status enum `project_status`

`planning`, `active`, `on_hold`, `completed`, `archived`

(The TypeScript type omits `archived`.)

### Transitions

| From | To | Who | Rule / how |
| --- | --- | --- | --- |
| — | `planning` | CEO | `create_project_with_budget` RPC. Requires name, location, budget > 0, valid dates, estimate engineer (active engineer), lead. Also creates one `budget_projects` row with `starting_budget = budget_ceiling`. Site engineer stays null. |
| `planning` | `active` | CEO | `activate_project_after_estimate` RPC. Requires `active_approved_estimate_id` pointing to an `approved` estimate of this project, and a site engineer (active engineer). Sets `assigned_engineer_id`. Writes audit + notifies SE. |
| `planning` | anything else | — | Blocked: "Approve the estimate and use Activate Project". |
| `active`/`on_hold`/`completed` | any status | CEO | `updateProjectAction` writes `status` freely (including back to `planning`). **No UI calls it.** [Q-1] |
| any | `archived` | CEO | `archiveProjectAction` also sets `budget_projects.is_archived`. **No UI calls it.** Archived projects are hidden everywhere. |

In practice the UI reaches only `planning → active`. There is no path to
`on_hold`, `completed`, or `archived`. Table `project_closure_submissions`
(status `submitted`/`approved`/`returned`, with final notes, progress %, material
/ other / payroll cost) exists and is seeded, but nothing reads or writes it. [Q-1]

### What each status unlocks

| Capability | Status required |
| --- | --- |
| Save/submit/reopen estimate | `planning` |
| Material requests, progress updates | `active`, `on_hold` |
| Document upload/delete | `active`, `on_hold` (read also `completed`) |
| Document upload check | `active`, `on_hold`, `completed` (the access query) |
| BOQ/BOM submit/review | any (not checked) [Q-9] |
| Purchase order updates | not checked |

### Visibility

- CEO: all non-archived projects.
- Engineer: `planning` projects where they are EE; other statuses where they are SE.
  An EE loses sight of the project once it is active unless also SE.

### Portfolio figures

- **Progress %** on the project list = weighted average of the retired
  `project_progress_activities` worksheet, not of progress updates. [Q-7]
- **Spent** = sum of `budget_items.actual_spent`.

## 3. Cost catalog

Table `cost_catalog_items`: name, category (`budget_item_category`), unit_label,
unit_cost ≥ 0, notes, is_active.

`budget_item_category`: `materials`, `labor`, `equipment`, `permits`,
`services`, `utilities`, `transportation`, `miscellaneous`.

| Action | Who |
| --- | --- |
| Create / edit item | any engineer (`saveCostCatalogItemAction`) |
| Archive item (`is_active = false`) | any engineer |
| Read | CEO, engineers |

The catalog is shared company-wide; there is no CEO approval of catalog prices. [Q-12]

## 4. Estimates

Tables `project_estimates`, `project_estimate_items`. Old files:
`cost-estimator-schema.sql`, `boq-item-structure.sql`,
`estimate-procurement-workflow.sql`, `actions/costEstimator.ts`,
`actions/estimateProcurement.ts`.

Estimate header: project_id, project_name/type/client/location/owner, notes,
status, estimate_total, requested_by, submitted_at, approved_by/at,
rejected_at, rejection_reason, budget_project_id.

Estimate line: catalog_item_id (optional), boq_section (default
"General Works", ≤ 120 chars), boq_item_number (≤ 40 chars), item name,
material name, category, unit, unit_cost, quantity, line_total, notes,
pricing_basis (`catalog` | `supplier_quote`), reference_supplier,
reference_quotation, sort_order.

Line rules:

- Lines with quantity ≤ 0 are dropped on save.
- line_total = round(qty × unit_cost, 2).
- Lines sharing a BOQ item number must share the same section and description.
- Snapshots: catalog values are copied onto the line; later catalog changes do
  not alter saved estimates.
- Supplier pricing requires supplier and quotation reference (enforced only in
  the CEO edit path).
- Saving replaces all lines (delete + insert).

### Status enum `estimate_status`

`draft`, `submitted`, `approved`, `rejected`

### Transitions

| From | To | Who | Rule |
| --- | --- | --- | --- |
| — | `draft` | EE **or** SE of a `planning` project | `saveProjectEstimateDraftAction`. Several estimates per project are allowed. |
| `draft` | `draft` (edit) | owner (requested_by) | Only drafts can be edited by the engineer. |
| `draft` | `submitted` | owner, who must be the EE, project `planning` | ≥ 1 line and a project name. Clears approval/rejection fields. |
| `submitted` | `submitted` (edit) | CEO | `ceo_update_submitted_estimate` RPC: change qty (> 0), unit cost (≥ 0), notes, pricing basis; **cannot add or remove lines**. Recomputes total. Audit stores before/after. |
| `submitted` | `approved` | CEO | `approve_project_estimate_with_baseline` RPC (see 4.1). |
| `approved` | `approved` | CEO | Re-approval allowed by the RPC. |
| `submitted` | `rejected` | CEO | `rejectProjectEstimateAction`. Reason is **optional**. [Q-5] |
| `rejected` | `draft` | owner (EE), project `planning` | `reopenRejectedEstimateAction`. |
| `draft`/`rejected` | deleted | owner | Hard delete. |
| any (incl. `approved`) | deleted | CEO | `deleteReviewedProjectEstimateAction`, no status check, hard delete. [Q-4] |

Total: the draft save stores the **client-supplied** `costEstimate` as
`estimate_total`, not the sum of lines; the CEO edit recomputes from lines. [Q-3]

### 4.1 Approval → baseline budget

`approve_project_estimate_with_baseline(estimate, actor)`:

1. Actor must be an active CEO; estimate `submitted` or `approved`; linked to a project.
2. If the project already has a different active approved estimate **and** any
   non-rejected/non-cancelled material request references its lines → error
   "cannot be replaced after procurement has started".
3. If replacing, delete old baseline `budget_items` whose `actual_spent = 0`.
   The old estimate keeps status `approved`. [Q-6]
4. Set estimate `approved`, link `budget_project_id`; set
   `projects.active_approved_estimate_id`.
5. Upsert one `budget_items` row per estimate line
   (`source_estimate_item_id`), status `upcoming`, estimated_cost = line_total.
6. Audit `project_estimate_approved`; notify the estimate owner.

No check that the estimate total fits within `budget_ceiling`. [Q-11]

A second, older approval path (`approveProjectEstimateAction` in
`actions/costEstimator.ts`) sets status without creating the baseline; it is
no longer called by the UI.

## 5. Budget

Tables `budget_projects` (one per project via `project_id`, starting_budget,
is_archived) and `budget_items` (name, status, category, estimated_cost,
actual_spent, source_estimate_item_id, source_material_request_id, sort_order).

### `budget_item_status`

`upcoming`, `ongoing`, `completed`

| Change | Trigger |
| --- | --- |
| create `upcoming` | estimate approval (planned lines) or first PO update for an unplanned request ("Unplanned – item", estimated = qty × actual price) |
| → `ongoing` | PO set to `ordered` |
| → `completed`, actual_spent = PO total | PO set to `received` (overwrites, does not add) [Q-8] |

`budget_project_type`: `new_build`, `renovation`, `extension`, `other`.

The old standalone Budget Tracker (`/budget-tracker`, `actions/budgetTracker.ts`)
lets CEO and engineers create/delete budget projects and items directly, and RLS
lets CEO, payroll manager, and engineers write both tables. The route now
redirects to `/projects`. [Q-10]

## 6. BOQ / BOM submissions

Table `project_boq_submissions`; private bucket `boq-submissions`. Old files:
`boq-bom-submissions.sql`, `actions/boqSubmissions.ts`,
`docs/boq-bom-submissions.md`.

Upload rules:

- Submitted by an engineer assigned to the project (EE or SE). Project status
  is not checked.
- Two files per submission: BOQ and BOM, each `.xlsx` or `.xls`, ≤ 5 MB.
  (Server-action body limit raised to 12 MB.)
- The engineer types each file's total (> 0).
- The system detects each total: first a row labelled "Grand Total", then
  "Total … cost/amount", then "Total" (sub-totals ignored); value = rightmost
  positive number in that row. Difference ≤ ₱1 counts as a match. Mismatch only
  warns; submission is still allowed. No total row → "couldn't check".
- Stores entered and detected totals, detected label (sheet, row), engineer notes.
- `version` = previous max + 1 (this is a sequence number, not an optimistic lock).
- Only one `pending` submission per project (partial unique index).
- CEO can preview sheets in-app and download (60-second signed URL).

### Status

`pending`, `approved`, `returned`, `superseded`

| From | To | Who | Rule |
| --- | --- | --- | --- |
| — | `pending` | EE or SE | No other pending submission. |
| `pending` | `approved` | CEO | All other `approved` rows of the project → `superseded`. |
| `pending` | `returned` | CEO | Comment **required**. |
| `returned` | — | — | Engineer submits a new version. |

Approved BOQ/BOM totals are displayed only. They do not feed the estimate,
budget, or cost tracking, and are not required for activation. [Q-9]

## 7. Material requests

Table `material_requests`. Old files: `construction-project-flow.sql`,
`estimate-procurement-workflow.sql`, `actions/materialRequests.ts`,
`actions/materialWorkflow.ts`.

Fields: project_id, requested_by, estimate_item_id (planned line, optional),
material_name, quantity > 0, unit, needed_by (required), site, priority
(`low`/`medium`/`high`/`urgent`), notes, status, approved/rejected by/at,
rejection_reason.

Creation rules (SE only, project `active`/`on_hold`):

- **Planned**: `estimate_item_id` must be a `materials` line of the project's
  active approved estimate. Quantity ≤ remaining = line qty − sum of
  non-rejected/non-cancelled requests on that line. Name and unit come from the line.
- **Unplanned**: free-text name and unit.

### Status

`submitted`, `approved`, `rejected`, `purchasing`, `ordered`, `received`, `cancelled`

| From | To | Who | Rule |
| --- | --- | --- | --- |
| — | `submitted` | SE | Rules above. |
| `submitted`/`approved`/`purchasing` | `purchasing` | CEO | `approve_material_request_and_create_order` RPC: creates (or updates) one draft PO per request, assigned to the **oldest active purchaser**, estimated unit cost = estimate line unit cost (0 if unplanned). Notifies SE and purchaser. |
| `submitted`/`approved`/`purchasing` | `rejected` | CEO | Reason **required**. Notifies SE. Does **not** cancel an existing PO. [Q-13] |
| `purchasing` | `received` | system | When the linked PO is marked `received`. |

`approved`, `ordered`, and `cancelled` are never set by any code. Engineers cannot
edit or cancel a request. (A CEO edit dialog exists but is not wired.) [Q-13]

## 8. Purchase orders

Table `purchase_orders`. Old files: `construction-project-flow.sql`,
`purchaser-workflow.sql`, `complete-workflow.sql`,
`estimate-procurement-workflow.sql`, `actions/purchasing.ts`,
`features/purchasing-approvals/utils/purchaseStatusRules.ts`.

Fields: project_id, material_request_id (unique when set), created_by,
assigned_to (purchaser), supplier_name, item_name, quantity, unit,
estimated_unit_cost, actual_unit_cost, quotation_reference, status,
delivery_status, scheduled_delivery_at, receipt_invoice_reference,
approved_by/at, ordered_at, received_at, notes.

### Status

`draft`, `submitted`, `approved`, `ordered`, `received`, `cancelled`

| From | To | Who | Rule |
| --- | --- | --- | --- |
| — | `draft` | system (CEO approving a material request) | |
| `draft` | `submitted` | purchaser | Supplier and quotation reference required (from `submitted` onward). |
| `submitted` | `draft` | purchaser | Allowed (pull back). |
| `draft`/`submitted` | `cancelled` | purchaser | |
| `submitted` | `approved` | CEO | `approvePurchaseOrderAction` (direct table update, guarded on `status = 'submitted'`). CEO cannot reject. [Q-14] |
| `approved` | `ordered` | purchaser | Sets `ordered_at`; budget line → `ongoing`. |
| `approved`/`ordered` | `received` | purchaser | Delivery status `delivered`, actual unit cost > 0, and a receipt/invoice file (PDF/PNG/JPEG ≤ 10 MB) uploaded now or earlier. |
| `approved`/`ordered` | `cancelled` | purchaser | Material request stays `purchasing`. [Q-13] |
| `received` | — | — | Final. |

Purchasers act only on POs assigned to them or unassigned; saving assigns the
PO to the saver. Transition rules live in TypeScript; the
`update_purchase_order_workflow` RPC validates only that the status value is
known, so the RPC itself would accept e.g. `draft → approved`. [Q-2]

### Delivery status

Purchaser sets: `pending`, `scheduled`, `in_transit`, `delivered`.

Two migrations define different check constraints on the same column
(`complete-workflow.sql` adds `verification_required`, `accepted`,
`issue_reported`); whichever ran first wins. Cost tracking reads `accepted` and
`verification_required`. [Q-15]

## 9. Delivery verification and receipts

- `delivery_verifications` (received qty, condition
  `accepted`/`missing`/`damaged`/`missing_and_damaged`, accepted flag, verifier)
  exists and is seeded, but **no code writes or reads it**. The purchaser marks
  the PO received; the site engineer never confirms delivery. [Q-15]
- On `received`, the RPC writes `project_material_receipts` (one per PO: item,
  qty, unit, total_cost = qty × actual unit cost, accepted_by = purchaser).
- Receipt files: `workflow_evidence` rows (entity_type purchase receipt) in the
  private `workflow-evidence` bucket, path
  `<project>/purchase-orders/<po>/<uuid>-<name>`. Downloadable by CEO, the
  assigned/unassigned purchaser, and the project's engineers (60-second URL).

## 10. Expenses

Table `project_expenses`: category (text), description, amount > 0,
expense_date, status, created_by, submitted_at, reviewed_by/at, review_notes,
purchase_order_id (unique when set).

### Status

`draft`, `submitted`, `approved`, `rejected`

Only one writer exists: on PO `received`, the RPC creates an `approved` expense
("Materials", amount = PO total, note "Automatically recorded from received
purchase order"). No UI or action creates, submits, or reviews manual expenses
(labor, permits, equipment, etc.). [Q-16]

## 11. Progress updates

Table `project_progress_updates`: overall_percent 0–100, completed_work_summary
(1–1000 chars), remarks (≤ 600), progress_date (default today in Asia/Manila).

| Action | Who | Rule |
| --- | --- | --- |
| Create | SE | project `active`/`on_hold` |
| Edit | SE | any update of the project (not only their own) |
| Delete | SE | hard delete |
| Read | CEO, EE, SE | |

No CEO review. The older weighted worksheet (`project_progress_activities` +
`project_progress_submissions`) is retired in the UI but its data still drives
the portfolio progress %. [Q-7]

`project_tasks` (todo/in_progress/completed/delayed) exists and is seeded; the
"My Tasks" and "Progress Reports" pages use mock data only. [Q-17]

## 12. Documents

Table `project_documents`; private bucket `project-documents`.

- Types: PDF, DOC, DOCX, XLS, XLSX, PNG, JPEG; ≤ 10 MB.
- Categories: `plans`, `reports`, `permits`, `contracts`, `photos`, `forms`, `other`.
- Upload: SE only, project `active`/`on_hold`/`completed`.
- Delete: uploader (SE), hard delete of row and file.
- Read/download: CEO, EE, SE (60-second signed URL).
- CEO cannot upload (e.g. contracts). [Q-18]

## 13. Activity log

Project tab "Activity Log", built in the browser from:
progress updates, legacy activity submissions, material requests (created only),
and document uploads. Actor for non-document events is always shown as the
site engineer.

Not included: estimate events, CEO approvals/rejections, BOQ/BOM, purchase
orders, receipts, activation. The `audit_logs` table records many of these
(`project_estimate_*`, `project_boq_*`, `project_activated_after_estimate`) but
the activity log does not read it. [Q-19]

## 14. Cost tracking

Project tab "Cost Tracking" (`features/project-cost-tracking`). Columns
`upcoming` / `ongoing` / `completed`.

Rows:

- One per non-rejected/non-cancelled material request (with its PO and receipt),
  plus POs without a request (except cancelled).
  - Stage `completed` if a receipt exists, PO `received`, or delivery `accepted`;
    `ongoing` if PO `ordered` or delivery `in_transit`/`delivered`/`verification_required`;
    else `upcoming`.
  - Estimated = qty × (estimated unit cost, else actual unit cost).
  - Actual (completed only) = receipt total, else qty × actual price.
- One per non-rejected expense (`approved` → completed, else upcoming).

Summary: starting budget (= `budget_ceiling`), estimated costs, actual
expenses (completed rows), remaining = starting − actual, counts per column.

Problems:

- A received PO appears twice — as the material row and as its auto-created
  expense — so actual spend is double-counted. [Q-8]
- Compares against the budget ceiling, not the approved estimate baseline. [Q-11]
- Planned budget lines that were never requested do not appear.

## 15. Notifications and audit

- `workflow_notifications` (recipient, kind, title, message, entity, read_at).
  Kinds written: `estimate_approved`, `project_activated`, `material_approved`,
  `material_rejected`, `purchase_assigned`. RLS is enabled with no policies, so
  it is readable only with the service role. [Q-20]
- `audit_logs` (actor, action, entity_type, entity_id, payload) — written by
  most estimate, BOQ, and activation actions; not by material requests, POs,
  documents, or progress updates.

## 16. Cross-cutting behavior in the old code

- Reads and writes almost all go through the **service-role client**; RLS
  policies exist but are mostly bypassed. Several write RPCs take `p_actor` as a
  parameter and are not explicitly revoked from `public`. [Q-2]
- Hard deletes are used for estimates, progress updates, documents, budget
  items, and in Reset Data (wipes projects, estimates, budgets, payroll, audit logs). [Q-4]
- No optimistic locking on any construction table. (GMEA projects do use a
  `version` column.)
- Quantities are `numeric(14,2)` here; GMEA uses 4 decimal places for quantities.
