# GMEA migration: handoff (2026-11-25)

Continues a Claude session that moved the GMEA workspace from the old system
(`../prodisenyo-probuild`, read-only) into V2. Decisions: `decisions.md` D-043.
Data-import runbook: `gmea-migration.md`.

## Owner's instructions (must keep)

- Migrate **GMEA data only** (21 `gmea_*` tables). No construction/payroll/users.
- **Keep the GMEA account's UI exactly as in the old system**, including the old frame
  (sidebar, mobile top bar, account card). Do not restyle GMEA screens to V2's look.
- Every user reference in migrated data → the existing **V2 GMEA account**.
- **Hard delete stays** for GMEA (exception to the void rule).
- **CEO: read-only** on all GMEA pages, inside V2's frame, with the unread rental-expense badge.
- Target is **production V2 directly**; back up before every load.
- Cutover: **load now, top up later** (re-run the import; `--prune` removes rows deleted in the old system).
- Ask the owner before deciding anything not covered here.

## Done

- `supabase/migrations/20261125000001_gmea_schema.sql`: old GMEA SQL carried over unchanged
  (same table shapes, so CSV rows load as-is).
- `supabase/migrations/20261125000002_gmea_v2_access.sql`: old `p_actor` RPCs locked down;
  `gmea_*` wrapper RPCs use `auth.uid()`, check role and version, write `audit_logs`; new RPCs
  for writes the old app did directly on tables. No direct table writes for users.
- Screens copied into `features/gmea-*`, shared old UI in `features/gmea-legacy/`, routes in
  `app/(app)/gmea-*` (old route names). `app/(app)/layout.tsx` gives the gmea role
  `GmeaShell` (old frame). Routes registered in `lib/auth/routeAccess.ts`; GMEA lands on `/gmea-dashboard`.
- `actions/gmea*.ts` call RPCs through the session client (no service-role key).
- Old look under Tailwind v4: `.gmea-legacy` scope in `app/globals.css` (v3 palette, radii,
  line heights, `space-y`/`divide-y`, workspace.css rules) and `lucide-react-gmea`
  (lucide-react 0.577). Portaled dialogs/menus wrap content in `<div className="gmea-legacy contents">`.
  Verified pixel-identical against the old app (projects, project detail, operation expenses,
  New-project dialog; desktop and 390px).
- `next.config.ts`: the Tailwind loader skips `*.module.css` (otherwise CSS modules lose scoping).
- `scripts/gmea-import.mjs` (`npm run gmea:import`): CSV → V2 in one transaction; dry run by
  default, `--commit` to save. Tested: exact row comparison, cent totals, rollback on bad
  CSV, top-up and `--prune`.
- `npm.cmd install` has been run on the owner's machine.
- Checks passed in a copy: `tsc`, `eslint` (0 errors), `next build`. Both migrations were tested
  on Postgres with a Supabase-like auth setup.

## Not done yet (next steps)

1. Run the app (`npm.cmd run dev`) and open `/gmea-dashboard` as the GMEA account.
2. Back up production V2, then apply the two migrations (`npx.cmd supabase db push`, or paste
   them into the SQL editor in order). Optionally regenerate `types/database.ts`.
3. Owner exports the 21 `gmea_*` CSVs from the old project into `migration-input\` plus the
   row-count query result (see `gmea-migration.md`). Dry run, compare counts, then `--commit`.
4. Check GMEA screens with real data as GMEA and as CEO, including the rentals screens
   (not pixel-compared: they need real data).
5. Open question for the owner: `xlsx@0.18.5` (old spreadsheet library, 1 high npm-audit
   finding, no npm fix). Option: switch the customer-income upload to the fixed SheetJS
   build or to `exceljs`. Do not run `npm audit fix --force` (it downgrades shadcn/exceljs).

## Known differences / left out

- Who-did-what history is lost: all actors become the GMEA account (owner's choice).
- Unread-expense notifications go to the single V2 CEO; duplicates per expense are merged.
- Toast messages use V2's toaster style.
- The old CLI workbook importers (`gmeaRentalWorkbookImport`, `gmeaRentalWeeklyImport`,
  `gmeaRentalIncomeImport`, `gmeaContractReconciliation`, weekly exclusions) were not ported: no screen used them.
- `migration-input/_port/` holds temporary porting files (git-ignored); safe to delete.

## Gotchas

- Do not "fix" GMEA files to V2 tokens or the D-031 brand. The old look is the requirement.
- Tailwind v4 differs from v3 (palette, `space-y`, line heights, radii). The scope in
  `globals.css` compensates; check visually if you change GMEA classes.
- On Windows use `npm.cmd` / `npx.cmd`.
- Never read or copy `../prodisenyo-probuild/.env.local` or its keys.
