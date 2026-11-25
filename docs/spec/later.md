# Later modules (out of scope today)

Short summary of what the old system has, so V2 does not block it. Details to be
specced when we start each module.

## Payroll and attendance (roles: payroll_manager, ceo, employee, engineer)

Flow: payroll manager uploads biometric attendance spreadsheets → app parses and
saves an `attendance_imports` batch → reviews attendance days → generates payroll
preview → adjusts rates, paid hours, overtime, deductions, holidays, cash
advances, leave → submits the payroll run → CEO approves or rejects.

- Employee identity: biometric aliases are resolved to canonical employees.
- Rates: per employee per branch/site (`employee_branch_rates`: daily rate,
  regular paid hours default 8, OT multiplier default 1.25).
- Statuses: payroll run `draft → submitted → approved | rejected`;
  adjustments and overtime `pending → approved | rejected`.
- Overtime requests: submitted by payroll manager, engineer, employee; approval
  mode `manual` or `auto_on_date` (auto-approved when payroll is generated).
- Also: holidays, work schedules, leave records, payslip export (PDF),
  attendance and payroll analytics, payroll change review.
- Open link to projects: closure submissions have a `payroll_cost` field, but
  labor cost is never charged to projects.
- Watch-outs: `actions/payroll.ts` is ~2,600 lines; most payroll tables are
  readable by every authenticated user.

## GMEA (roles: gmea, ceo read-only)

> **Moved to V2 on 2026-11-25 (D-043).** Kept below as the description of the module.

A separate company workspace, not linked to construction projects.

- **Projects**: contract amount, payment-term templates (80/20, 30/70, 75/25,
  30/30/30/10, custom) that must total the contract exactly; posted/voided
  payment receipts; expenses with VAT (12%, inclusive/exclusive), supplier,
  OR/invoice no., refunds; partner profit shares (default 50/50); project status
  and tax fields; `version` column for stale-save protection.
- **Rentals**: equipment register and statuses, bookings, rental income and
  collections, rental expenses and workers, weekly/historical spreadsheet imports.
- **Operation expenses**: company overhead with period filters.
- CEO gets unread notifications for new GMEA expenses.
- Writes already go through one service-only mutation RPC per area (a good
  precedent for V2). Note: GMEA projects can be permanently deleted, which
  conflicts with the V2 void/supersede rule.
