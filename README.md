# ProBuild V2

Prodisenyo ProBuild construction ERP, rebuilt. Rules for contributors (and
Claude) are in [CLAUDE.md](CLAUDE.md); specs and decisions in [docs/spec/](docs/spec/).

## Run it

```powershell
npm.cmd install
npm.cmd run dev          # http://localhost:3000
```

`.env.local` needs `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`, and `DEMO_SEED_PASSWORD`. Never commit it.

## Database

Migrations live in `supabase/migrations/` and are applied to the linked project with:

```powershell
npx.cmd supabase db push --remote
npm.cmd run db:types     # regenerate types/database.ts after schema changes
```

## Demo accounts

`npm.cmd run seed:demo` creates one account per role (password = `DEMO_SEED_PASSWORD`)
and sample projects, plus two real BOMs from `scripts/demo-data/` (18-Door Bachelor's Pad and
Mr. Sizzlers Restaurant) as planning projects with a materials-only draft estimate. Rerunning it is safe.

| Username | Role | Lands on |
| --- | --- | --- |
| `ceo` | CEO | `/dashboard` — approvals waiting |
| `engineer` | Estimator (KC Lim: Dela Cruz Residence, Santos Townhouse) | `/projects` |
| `engineer2` | Estimator (Julito Ochia: Bautista, Mabini Warehouse, BOM projects) | `/projects` |
| `site_engineer` | Site engineer (Junriel Rebalde, runs Dela Cruz Residence) | `/projects` |
| `site_engineer2` | Site engineer (Jonathan Ouano, runs Bautista Commercial Building) | `/projects` |
| `purchaser` | Purchaser | `/purchasing` |
| `accounting` | Accounting | `/accounting` — expenses returned / waiting |
| `admin`, `payroll`, `gmea`, `employee` | Out-of-scope roles | "coming later" page |

Sample data:

- **Dela Cruz Residence** — active; purchases at every stage (awaiting CEO request
  approval, needs quote, price awaiting CEO, approved waiting for the PO, PO on credit
  with partial delivery and a downpayment, cash with no PO settled), Accounting expenses
  (approved payroll, payroll waiting for the CEO, a returned subcontractor payment,
  equipment on a whole scope), two progress updates, one document. Plus company overhead
  (rent approved, utilities waiting).
- **Mabini Warehouse** — planning; estimate submitted, waiting for the CEO.
- **Santos Townhouse** — planning; draft estimate in progress.

## Workflow in this build

1. CEO creates a project (budget ceiling, VAT) and picks the estimate engineer.
2. The estimate engineer builds the estimate as BOQ items (scope, quantity, unit), each
   with detailed material, labor, equipment or subcontractor-quote lines, uploads the
   Excel estimate (required), and submits. The system checks the Excel grand total
   against the system total and warns on a difference.
3. CEO approves (becomes the baseline) or returns it with a reason.
4. CEO activates the project and picks the site engineer.
5. Purchasing:
   - Site engineer requests an item and picks the purchaser. Above-estimate quantities
     need a reason. **CEO approves the request.**
   - The purchaser buys it in one or more orders. **CEO approves the price** on the first
     order, on any higher price, or when ordering more than the approved balance.
     Otherwise the order goes straight to ready-to-pay.
   - Purchaser uploads the PO (agreement, not a payment) — or a receipt if paying cash
     with no PO. Purchaser or Accounting records each payment with its receipt
     (never more than the unpaid balance).
   - Site engineer records each delivery once a PO or payment exists (split deliveries
     allowed). An order is settled when all is delivered and all is paid.
6. Accounting adds project expenses (labor per payroll period, subcontractors,
   equipment, permits) and company overhead with proof; **the CEO approves each one.**
7. Site engineer posts progress updates; CEO and project engineers upload documents.
8. Cost tracking: ceiling, approved estimate, pending, committed, and actual (orders with
   a PO or payment count in full; approved expenses count per estimate line).

Dates display month first (MM/DD/YYYY).

Not built yet: BOQ/BOM line import from Excel, CEO selling-price/markup view, activity log, user management UI, payroll, GMEA. See `docs/spec/decisions.md`.

`npm.cmd run seed:demo:reset` rebuilds only the demo projects, BOM projects included (other data is untouched).

`seed:demo` also adds 24 bulk projects at every stage (draft, submitted and returned estimates; active projects
with requests, orders, deliveries, payments, expenses and progress) plus 3 months of operating expenses, to test
long lists and phones. Rerunning skips what already exists; `seed:demo:reset` rebuilds both.
