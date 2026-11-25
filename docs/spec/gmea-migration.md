# GMEA data migration runbook (old ProBuild → V2)

Decision: D-043. Moves the 21 `gmea_*` tables. Production is loaded directly, so
**take a backup before every load** (step 3).

## What you need

- The V2 GMEA account already exists (its username or email).
- Exactly one active CEO account in V2 (it receives the unread-expense notifications).
- The two GMEA migrations applied to the V2 database:
  `20261125000001_gmea_schema.sql`, `20261125000002_gmea_v2_access.sql`.
- Node.js on this computer and `npm.cmd install` run once in this folder.

## 1. Export the old data (old Supabase project)

1. In the **old** project's SQL Editor, run this and save the result (row counts):

   ```sql
   select table_name,
          (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', table_name), false, true, '')))[1]::text::int as rows
   from information_schema.tables
   where table_schema = 'public' and table_name like 'gmea\_%'
   order by table_name;
   ```

2. In **Table Editor**, export every `gmea_*` table as CSV (21 files, empty ones too)
   into `migration-input\` in this folder. Keep the names Supabase gives them
   (`gmea_projects_rows.csv`) or rename to `gmea_projects.csv`; both work.

`migration-input/` is git-ignored. The files contain financial data: do not commit
or share them.

## 2. Point the script at V2

In the **V2** Supabase dashboard: **Connect → Session pooler**, copy the URI and remove
`:[YOUR-PASSWORD]` from it. In PowerShell:

```powershell
$env:GMEA_TARGET_DB_URL = "postgresql://postgres.<v2-project-ref>@<pooler-host>:5432/postgres"
```

The script asks for the database password when it runs.

## 3. Back up V2

Dashboard → **Database → Backups**: confirm today's backup exists, or create one
(on plans with point-in-time recovery, note the current time instead).

## 4. Dry run (saves nothing)

```powershell
node scripts/gmea-import.mjs --gmea-user <gmea username or email>
```

It loads everything in one transaction, checks it, prints a table, then rolls back.
Check that:

- "CSV rows" matches the row counts from step 1 for every table.
- It ends with **All checks passed**.
- Notes are expected (seed lists replaced, duplicate notifications merged).

## 5. Load

```powershell
node scripts/gmea-import.mjs --gmea-user <gmea username or email> --commit
```

A report is written to `migration-input\import-report-<time>.json`, and one
`gmea.migration.import` row to `audit_logs`.

## 6. Check in the app

Sign in as the GMEA account: projects, rentals, operation expenses and totals match
the old system. Sign in as the CEO: GMEA pages are read-only and the Rentals badge
shows unread expenses.

## Top-up at cutover

Until cutover, the old system stays in use. At cutover:

1. Stop GMEA entries in the old system.
2. Export all 21 tables again (step 1) into a fresh `migration-input\` folder.
3. Back up V2 (step 3).
4. Dry run with `--prune`: "Only in V2" shows rows deleted in the old system since the
   first load. These are removed only with `--prune`.

   ```powershell
   node scripts/gmea-import.mjs --gmea-user <gmea> --prune
   node scripts/gmea-import.mjs --gmea-user <gmea> --prune --commit
   ```

Rows are matched by id: new rows are added, changed rows are overwritten with the old
system's version. Anything entered in V2's GMEA screens before cutover is overwritten
or (with `--prune`) removed, so start using V2 for GMEA only after the final load.

## What the script changes in the data

- Every user reference (created/updated/recorded/voided/completed/imported by) is set
  to the V2 GMEA account, including user ids inside JSON fields.
- Unread-expense notifications are set to the V2 CEO; one per expense is kept.
- The seeded supplier/method lists and rental expense categories are replaced by the
  old system's rows (same names, old ids), so old expenses keep their categories.
- Ids, versions, amounts and timestamps are copied unchanged.
- The "notify CEO of new rental expense" trigger is paused during the load, so
  migrated expenses do not create new notifications.

If any check fails, nothing is saved; the message says which table and what differs.
