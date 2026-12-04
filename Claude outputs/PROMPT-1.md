# Build: PO vs receipt, multiple payments, and the Accounting role (ProBuild V2)

You are working in the ProBuild V2 repo. Before changing anything, read `CLAUDE.md`, then
`docs/spec/decisions.md` entries **D-030, D-044 and D-045**, then `docs/spec/projects.md`
§7–9 (purchasing). D-044 and D-045 were decided by the owner on 2026-12-03 and are the
source of truth for this task. Follow every rule in `CLAUDE.md` (writes: server action →
one RPC; reads: RLS; integer cents; Asia/Manila dates; `version` on editable rows; never
hard-delete financial records — void with reason; register every new route in
`lib/auth/routeAccess.ts`; UI tokens only, `StatusBadge` for status, amber only for
"needs your action").

The attached images show the intended UI (sample data, not real records):
1. `1-upload-document-PO.png` — upload step with "PO" chosen
2. `2-upload-document-receipt.png` — same step with "Receipt or invoice" chosen
3. `3-order-delivery-and-payment.png` — order view: delivery and payment tracked separately
4. `4-accounting-things-to-do.png` — Accounting landing page
5. `5-accounting-add-expense-labor.png` — add expense, Labor chosen
6. `6-accounting-add-expense-other.png` — add expense, Subcontractor chosen (same fields for
   equipment and permits)
7. `7-accounting-unpaid-pos-by-project.png` — unpaid POs, grouped by project
8. `8-accounting-project-expenses.png` — one project's expenses
9. `9-accounting-company-overhead.png` — company overhead
10. `10-ceo-expense-decision.png` — the CEO deciding on an expense (inside the CEO inbox)

---

## Part 1 — PO and receipt are separate documents (D-044)

### What changes
Today an order goes `ready_to_pay → paid` (one receipt required) `→ received`, and the site
engineer can record deliveries only on a **paid** order. That no longer matches how the
company buys: suppliers deliver on credit, and one order can be paid in several payments.

### Rules
- The purchaser's "Record payment and upload receipt" step becomes **"Upload PO or receipt"**.
  It first asks **"What are you uploading?"**:
  - **Purchase order (PO)** — the agreement with the supplier. Fields: PO number, PO date,
    payment terms (pay before delivery / cash on delivery / downpayment, balance on credit /
    credit — pay within N days), downpayment amount and balance due date when relevant,
    PO file (required). Saving it does **not** record any payment. See image 1.
  - **Receipt or invoice** — a payment. Fields: amount paid, date paid, OR/invoice number,
    paid by (check / bank transfer / cash), receipt file (required). Show paid before, this
    payment, and balance after. **A payment can never exceed the unpaid balance** (enforce in
    the RPC, not only the UI). See image 2.
- One order can have **many payments**, each with its own amount, date, OR/invoice no.,
  method and receipt file. Payments are voided with a reason, never deleted.
- The PO is made outside ProBuild; we only store the uploaded file. Do not generate PDFs.
- **Deliveries:** the site engineer may record deliveries once a PO is uploaded **or** any
  payment exists (not only after full payment).
- **Cash with no PO** still works: uploading a receipt directly is allowed.
- **Expense rule:** the **full PO amount counts as a project expense in cost tracking as
  soon as the PO is uploaded**, paid or not.
- **Who sees PO files and payment details:** purchaser, CEO, Accounting only (RLS +
  storage access). Engineers and foremen still see the expense in project tracking, but
  not the PO file or payments. What they see per line stays as it is today.
- Order view (image 3): status chips (PO issued / delivery progress / payment progress),
  a Delivery card (recorded by the site engineer) and a Payment card (recorded by the
  purchaser or Accounting) side by side, a Documents table that labels each file
  ("Agreement — not a payment" vs "Payment"), and a warning when delivered value is more
  than paid ("₱X owed for goods already delivered", with balance and due date).
- An order is **settled** when everything is delivered (or closed short) **and** fully paid.

### Data and status changes (propose the exact migration before writing it)
- Remove the `paid` order status and the `purchase_orders_paid_has_receipt` constraint;
  add PO fields to `purchase_orders` (po_number, po_date, payment_terms, downpayment,
  balance_due_date, po file path/name/mime) or a PO documents table — your call, explain it.
- New `purchase_payments` table: order_id, amount numeric(14,2), paid_on date, method,
  or_number, receipt path/name/mime, recorded_by, void fields, version, timestamps. RLS
  select for purchaser (own orders), CEO, accounting.
- Payment progress (paid / balance) and delivery progress are **computed**, not stored
  as a status.
- Update `features/purchasing/utils/purchaseStatus.ts` (labels, actions, purchaser
  queues), `features/costs/utils/costSummary.ts`, and the CEO/purchaser screens that
  mention "Ready to pay" or "Paid".
- **Open — ask the owner before deciding:** how "PO uploaded = expense" maps onto D-030's
  pending / committed / actual buckets on the Costs tab (is an uploaded-but-undelivered PO
  "actual", or a new "PO issued" bucket?).

---

## Part 2 — Accounting role (D-045)

### Rules
- New `app_role` value **`accounting`**, with its own landing page and routes in
  `lib/auth/routeAccess.ts` (same change), and an entry in `docs/spec/roles.md`.
- **Project expenses**, added by Accounting per project, in four categories:
  1. Labor (workers' pay)
  2. Subcontractor payments
  3. Equipment rental, fuel, hauling
  4. Permits, fees, misc. site costs
- **Labor** is entered as **one total per payroll period per project** (e.g. "Week of
  11/24–11/30/2026: ₱84,500.00") **plus the number of workers**, and tied to the approved
  estimate's **labor line(s)**.
- Other categories are tied to a **BOQ scope/line** of the approved estimate (subcontractor
  payments to the matching subcontract line), so the Costs tab compares planned vs actual
  per line — this replaces "Labor and subcontract lines show their planned amounts only".
- **Proof file is required** on every expense (receipt, invoice or payroll summary;
  PDF/PNG/JPEG ≤ 10 MB, same upload rules as receipts).
- **CEO approves each expense before it counts.** The CEO can approve, or return it with a
  required reason; Accounting revises and resubmits. Approved expenses are voided with
  reason, never deleted. Add expenses to the CEO's approval inbox.
- **Company overhead** (office rent, admin salaries, utilities — no project) is a separate
  list kept by Accounting, with the same proof and CEO-approval rules.
- **PO payments:** both the purchaser and Accounting can record supplier payments and
  upload receipts on POs (Part 1). Accounting can see all POs and unpaid balances.

### Screens to build (desktop first; see images 4–10)
- **Accounting lands on "Things to do"** (image 4): expenses the CEO returned (with the
  reason and "Fix and resubmit"), supplier PO payments overdue or due soon ("Record
  payment"), projects missing last period's labor entry, and a side list of what is
  waiting for the CEO. Summary tiles on top.
- **Add / edit expense** (images 5–6): the kind of expense first. Labor: project, payroll
  period from–to, number of workers, total, labor line. Other kinds: project, estimate
  line, paid to, date, OR/invoice no., amount, what it was for. All: a "plan for this
  line" bar (approved so far, this expense, left on the plan), proof file (required),
  optional note for the CEO, "Send to CEO".
- **Unpaid POs, grouped by project** (image 7): totals (total unpaid, overdue, due in
  7 days, owed for goods already delivered); filters (all / overdue / due in 7 days /
  delivered but not fully paid); per project a subtotal and rows with PO amount, paid bar
  with a marker for delivered value, balance, due chip, "Record payment"; Export to Excel.
  Projects with nothing unpaid are hidden.
- **Project expenses** (image 8): project picker, four cards (approved vs planned per
  kind, with amounts waiting for the CEO), a list filterable by status (with CEO /
  returned / approved / voided). Voided rows stay, crossed out. Export to Excel.
- **Company overhead** (image 9): month picker, totals by type, list with status and
  proof.
- **CEO decision on an expense** (image 10), inside the existing CEO approval inbox:
  workers, cost per worker, previous period, estimate line, "plan if approved" bar,
  a warning when labor used % of plan is ahead of work done %, proof file link, approve,
  return with a required reason.

### Assumptions in the mockups — confirm with the owner before building
- Payroll periods are weekly (drives the "labor not entered yet" reminder).
- Overhead types: Rent, Salaries, Utilities, Supplies/other.
- Export to Excel on the unpaid POs and expenses pages.

### Not now
- What engineers and foremen see of approved expenses (line amounts vs totals only).
- Whether the future payroll module replaces manual labor totals.
- Phone layouts for Accounting (desktop is the main device; keep pages usable at 390px).

---

## How to work
1. Read the files named above and the current purchasing migrations/RPCs.
2. Post a short plan: migrations (tables, enum changes, RLS, RPCs), actions, screens, and
   the open questions. **Wait for the owner's OK before writing migrations.**
3. Build in this order: Part 1 data + RPCs → Part 1 UI → Accounting role + routes →
   expenses data + RPCs → expenses UI → CEO approval → Costs tab update.
4. Every RPC re-checks role, active status and project scope; locks rows; checks
   `version`; writes an audit row; raises plain, action-oriented errors.
5. Check new screens at 390px and 1366px. Run type-check and lint. Update
   `docs/spec/projects.md` and `docs/spec/roles.md` to match what you built.
