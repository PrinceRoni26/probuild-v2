#!/usr/bin/env node
// GMEA data migration: old ProBuild (CSV exports) -> V2 database. See docs/spec/gmea-migration.md.
//
//   node scripts/gmea-import.mjs --gmea-user <username or email>            (dry run: checks, then rolls back)
//   node scripts/gmea-import.mjs --gmea-user <username or email> --commit   (saves)
//
// Options:
//   --dir <folder>     CSV folder (default: migration-input). One file per table:
//                      <table>.csv or <table>_rows.csv (Supabase's export name).
//   --commit           Save the changes. Without it everything is rolled back.
//   --prune            Also delete V2 GMEA rows that are not in this export (top-up after
//                      records were deleted in the old system). Shown in the dry run first.
//   --ca <file>        Verify the server certificate with this CA file (Supabase CA).
//
// Target database: set GMEA_TARGET_DB_URL to the V2 session-pooler URI WITHOUT the password
// (postgresql://postgres.<ref>@<host>:5432/postgres). The password is asked for at a prompt.
//
// What it does, all in ONE transaction:
//   1. Reads the 21 gmea_* CSVs into temporary staging tables (typed like the real ones).
//   2. Points every user reference at the V2 GMEA account (owner decision, D-043);
//      unread-expense notifications go to the V2 CEO, the only role that can see them.
//   3. Upserts into the real tables by primary key, parents before children, with the
//      "notify CEO of new rental expense" trigger paused (old notifications are copied as-is).
//   4. Checks: every staged row equals its saved row, row counts, and money totals
//      (computed separately from the CSV text, in cents).
//   5. Commits only with --commit and only if every check passed.

import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import pg from "pg";

const TABLES = [
  "gmea_projects", "gmea_expenses", "gmea_collections", "gmea_collection_receipts",
  "gmea_expense_notifications", "gmea_partners", "gmea_expense_options", "gmea_operation_expenses",
  "gmea_rental_equipment", "gmea_rentals", "gmea_rental_items", "gmea_rental_workers",
  "gmea_rental_worker_assignments", "gmea_rental_payments", "gmea_rental_expense_categories",
  "gmea_rental_expenses", "gmea_rental_expense_notifications", "gmea_rental_historical_income",
  "gmea_rental_history_import_ledger", "gmea_rental_income_imports", "gmea_rental_customer_income",
];
// Reference tables the migration seeds. The old rows (with their own ids) replace unused seed rows.
const SEEDED = {
  gmea_expense_options: "field || '|' || lower(value)",
  gmea_rental_expense_categories: "lower(name)",
};
const NOTIFY_TRIGGER = ["gmea_rental_expenses", "gmea_rental_expense_notify_ceos"];
const RECIPIENT_TABLES = new Set(["gmea_expense_notifications", "gmea_rental_expense_notifications"]);

// ---------------------------------------------------------------------------------------------
function parseArgs(argv) {
  const args = { dir: "migration-input", commit: false, prune: false, ca: null, gmeaUser: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--commit") args.commit = true;
    else if (a === "--prune") args.prune = true;
    else if (a === "--dir") args.dir = argv[++i];
    else if (a === "--ca") args.ca = argv[++i];
    else if (a === "--gmea-user") args.gmeaUser = argv[++i];
    else throw new Error(`Unknown option ${a}`);
  }
  if (!args.gmeaUser) throw new Error("Pass --gmea-user <username or email> of the V2 GMEA account.");
  return args;
}

/** RFC 4180 CSV: quoted fields, "" escapes, newlines inside quotes, CRLF, BOM. */
export function parseCsv(text) {
  text = text.replace(/^﻿/, "");
  const rows = [];
  let row = [], field = "", quoted = false, wasQuoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += c;
    } else if (c === '"' && field === "") { quoted = true; wasQuoted = true; }
    else if (c === ",") { row.push({ v: field, q: wasQuoted }); field = ""; wasQuoted = false; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push({ v: field, q: wasQuoted }); rows.push(row); row = []; field = ""; wasQuoted = false;
    } else field += c;
  }
  if (quoted) throw new Error("CSV ends inside a quoted field.");
  if (field !== "" || wasQuoted || row.length) { row.push({ v: field, q: wasQuoted }); rows.push(row); }
  const nonEmpty = rows.filter((r) => !(r.length === 1 && r[0].v === "" && !r[0].q));
  if (!nonEmpty.length) return { header: [], records: [] };
  const header = nonEmpty[0].map((f) => f.v.trim());
  const records = nonEmpty.slice(1).map((r, n) => {
    if (r.length !== header.length) throw new Error(`Row ${n + 2} has ${r.length} fields, header has ${header.length}.`);
    return r;
  });
  return { header, records };
}

/** Exact decimal text -> integer cents (BigInt). Supports up to 2 decimals (numeric(14,2)). */
function toCents(text) {
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text.trim());
  if (!m) throw new Error(`Not a number: "${text}"`);
  const frac = (m[3] ?? "").padEnd(2, "0");
  if (frac.length > 2 && /[1-9]/.test(frac.slice(2))) throw new Error(`More than 2 decimals: "${text}"`);
  const cents = BigInt(m[2]) * 100n + BigInt(frac.slice(0, 2));
  return m[1] ? -cents : cents;
}

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (s.includes(question)) process.stdout.write(s); };
    rl.question(question, (answer) => { rl.close(); process.stdout.write("\n"); resolve(answer); });
  });
}

const q = (id) => `"${id.replace(/"/g, '""')}"`;

// ---------------------------------------------------------------------------------------------
async function main() {
  const args = parseArgs(process.argv.slice(2));
  const url = process.env.GMEA_TARGET_DB_URL;
  if (!url) throw new Error("Set GMEA_TARGET_DB_URL (V2 session-pooler URI without the password).");
  if (/:[^/@:]+@/.test(url.replace(/^postgres(ql)?:\/\//, ""))) {
    throw new Error("Remove the password from GMEA_TARGET_DB_URL; the script asks for it.");
  }

  // 1. Read CSVs --------------------------------------------------------------------------
  const csv = {};
  const missing = [];
  for (const t of TABLES) {
    const file = [`${t}.csv`, `${t}_rows.csv`].map((f) => path.join(args.dir, f)).find((f) => fs.existsSync(f));
    if (!file) { missing.push(t); continue; }
    csv[t] = { file, ...parseCsv(fs.readFileSync(file, "utf8")) };
  }
  if (missing.length) throw new Error(`Missing CSV for: ${missing.join(", ")}. Export every gmea_* table, empty ones too.`);

  const password = process.env.PGPASSWORD ?? (await askHidden("V2 database password: "));
  const client = new pg.Client({
    connectionString: url,
    password,
    ssl: args.ca ? { ca: fs.readFileSync(args.ca, "utf8"), rejectUnauthorized: true } : { rejectUnauthorized: false },
    application_name: "gmea-import",
  });
  await client.connect();
  const report = { startedAt: new Date().toISOString(), mode: args.commit ? "commit" : "dry-run", tables: {}, problems: [], notes: [] };

  try {
    await client.query("begin");
    await client.query("set local statement_timeout = 0");
    await client.query("set local lock_timeout = '15s'");

    // 2. Accounts ------------------------------------------------------------------------
    const gmea = await client.query(
      `select p.id, p.username from public.profiles p left join auth.users u on u.id = p.id
       where p.role = 'gmea' and p.is_active and (lower(p.username) = lower($1) or lower(u.email) = lower($1))`,
      [args.gmeaUser],
    );
    if (gmea.rowCount !== 1) throw new Error(`Found ${gmea.rowCount} active GMEA accounts matching "${args.gmeaUser}"; expected 1.`);
    const gmeaId = gmea.rows[0].id;
    const ceos = await client.query(`select id from public.profiles where role = 'ceo' and is_active order by created_at`);
    const ceoId = ceos.rowCount === 1 ? ceos.rows[0].id : null;
    if (!ceoId) report.notes.push(`Found ${ceos.rowCount} active CEO accounts (need exactly 1): GMEA notifications are skipped.`);
    console.log(`GMEA account: ${gmea.rows[0].username} (${gmeaId})${ceoId ? `; CEO for notifications: ${ceoId}` : ""}`);

    // 3. Schema metadata -------------------------------------------------------------------
    const cols = await client.query(
      `select c.relname as tbl, a.attname as col, format_type(a.atttypid, a.atttypmod) as type, a.attnotnull as notnull,
              a.atthasdef as hasdef, t.typcategory as cat
       from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
       join pg_type t on t.oid = a.atttypid
       where n.nspname = 'public' and c.relname = any($1) and a.attnum > 0 and not a.attisdropped order by c.relname, a.attnum`,
      [TABLES],
    );
    const meta = Object.fromEntries(TABLES.map((t) => [t, cols.rows.filter((r) => r.tbl === t)]));
    const pks = await client.query(
      `select c.relname as tbl, array_agg(a.attname::text order by k.ord) as cols
       from pg_index i join pg_class c on c.oid = i.indrelid
       cross join lateral unnest(i.indkey) with ordinality k(attnum, ord)
       join pg_attribute a on a.attrelid = c.oid and a.attnum = k.attnum
       where i.indisprimary and c.relname = any($1) group by c.relname`,
      [TABLES],
    );
    const pk = Object.fromEntries(pks.rows.map((r) => [r.tbl, r.cols]));
    const fks = await client.query(
      `select c.conrelid::regclass::text as tbl, c.confrelid::regclass::text as ref, a.attname as col
       from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
       where c.contype = 'f' and c.conrelid::regclass::text = any($1)`,
      [TABLES],
    );
    const userCols = {};
    const deps = Object.fromEntries(TABLES.map((t) => [t, new Set()]));
    for (const f of fks.rows) {
      if (f.ref === "profiles") (userCols[f.tbl] ??= []).push(f.col);
      else if (f.ref !== f.tbl) deps[f.tbl].add(f.ref);
    }
    // Parents before children.
    const order = [];
    const visit = (t, stack = new Set()) => {
      if (order.includes(t)) return;
      if (stack.has(t)) throw new Error(`Foreign-key cycle at ${t}`);
      stack.add(t);
      for (const d of deps[t]) visit(d, stack);
      order.push(t);
    };
    TABLES.forEach((t) => visit(t));

    // 4. Validate headers and build rows ---------------------------------------------------
    const oldUserIds = new Set();
    for (const t of TABLES) {
      const names = meta[t].map((c) => c.col);
      const extra = csv[t].header.filter((h) => !names.includes(h));
      const absent = meta[t].filter((c) => !csv[t].header.includes(c.col) && c.notnull && !c.hasdef).map((c) => c.col);
      if (extra.length) throw new Error(`${csv[t].file}: columns not in V2: ${extra.join(", ")}`);
      if (absent.length) throw new Error(`${csv[t].file}: required columns missing: ${absent.join(", ")}`);
      const idx = (name) => csv[t].header.indexOf(name);
      for (const r of csv[t].records) for (const c of userCols[t] ?? []) {
        const v = idx(c) >= 0 ? r[idx(c)].v.trim() : "";
        if (v) oldUserIds.add(v.toLowerCase());
      }
    }
    oldUserIds.delete(gmeaId);
    const uuidRe = new RegExp([...oldUserIds].map((s) => s.replace(/[-]/g, "\\-")).join("|") || "(?!)", "gi");
    console.log(`Old user ids found: ${oldUserIds.size}; all are pointed at the GMEA account.`);

    const staged = {};
    for (const t of TABLES) {
      const header = csv[t].header;
      const byName = Object.fromEntries(meta[t].map((c) => [c.col, c]));
      const isRecipientTable = RECIPIENT_TABLES.has(t);
      if (isRecipientTable && !ceoId) { staged[t] = []; continue; }
      const rows = csv[t].records.map((r, n) => {
        const o = {};
        header.forEach((h, i) => {
          const c = byName[h];
          let v = r[i].v;
          if (v === "" && !r[i].q) {
            // Empty cell: NULL if allowed, '' for required text, otherwise an error.
            if (!c.notnull) { o[h] = null; return; }
            if (c.cat === "S") { o[h] = ""; return; }
            throw new Error(`${csv[t].file} row ${n + 2}: ${h} is empty but required.`);
          }
          if ((userCols[t] ?? []).includes(h)) v = h === "recipient_id" ? ceoId : gmeaId;
          // JSON stays text here (Postgres parses it, so numbers keep their exact digits).
          if (c.type === "jsonb" || c.type === "json") o[h] = v.replace(uuidRe, gmeaId);
          else o[h] = v;
        });
        return o;
      });
      // All notifications now point at one CEO: keep one row per expense (unread wins).
      if (isRecipientTable) {
        const byExpense = new Map();
        for (const o of rows) {
          const prev = byExpense.get(o.expense_id);
          if (!prev || (prev.read_at && !o.read_at)) byExpense.set(o.expense_id, o);
        }
        if (byExpense.size !== rows.length) report.notes.push(`${t}: merged ${rows.length - byExpense.size} duplicate notifications (one CEO in V2).`);
        staged[t] = [...byExpense.values()];
      } else staged[t] = rows;
    }

    // 5. Staging tables --------------------------------------------------------------------
    for (const t of TABLES) {
      await client.query(`create temp table ${q("stg_" + t)} (like public.${q(t)} including defaults) on commit drop`);
      // Raw copy with every column as text, then cast into the typed staging table, so
      // Postgres (not JavaScript) parses numbers, dates and JSON.
      const header = csv[t].header;
      await client.query(`create temp table ${q("raw_" + t)} (${header.map((h) => `${q(h)} text`).join(", ")}) on commit drop`);
      const rows = staged[t];
      for (let i = 0; i < rows.length; i += 500) {
        await client.query(
          `insert into ${q("raw_" + t)} select * from jsonb_populate_recordset(null::${q("raw_" + t)}, $1::jsonb)`,
          [JSON.stringify(rows.slice(i, i + 500))],
        );
      }
      // Only the CSV's columns are filled; columns the export lacks get their V2 default.
      const typeOf = Object.fromEntries(meta[t].map((c) => [c.col, c.type]));
      await client.query(
        `insert into ${q("stg_" + t)} (${header.map(q).join(", ")})
         select ${header.map((h) => `${q(h)}::${typeOf[h]}`).join(", ")} from ${q("raw_" + t)}`,
      );
      const c = await client.query(`select count(*)::int n from ${q("stg_" + t)}`);
      if (c.rows[0].n !== rows.length) throw new Error(`${t}: staged ${c.rows[0].n} of ${rows.length} rows.`);
    }

    // 6. Seeded reference rows: replace unused seed rows that the old data also has --------
    for (const [t, key] of Object.entries(SEEDED)) {
      const refs = fks.rows.filter((f) => f.ref === t);
      const unused = refs.map((f) => `not exists (select 1 from public.${q(f.tbl)} x where x.${q(f.col)} = s.id)`).join(" and ") || "true";
      const r = await client.query(
        `delete from public.${q(t)} s
         where ${unused}
           and not exists (select 1 from ${q("stg_" + t)} n where n.id = s.id)
           and exists (select 1 from ${q("stg_" + t)} n where (${key.replace(/\b(field|value|name)\b/g, "n.$1")}) = (${key.replace(/\b(field|value|name)\b/g, "s.$1")}))`,
      );
      if (r.rowCount) report.notes.push(`${t}: replaced ${r.rowCount} seed rows with the old system's rows (same names, old ids).`);
    }

    // 7. Upsert into real tables, parents first -------------------------------------------
    await client.query(`alter table public.${q(NOTIFY_TRIGGER[0])} disable trigger ${q(NOTIFY_TRIGGER[1])}`);
    for (const t of order) {
      const names = meta[t].map((c) => q(c.col)).join(", ");
      const keys = pk[t].map(q).join(", ");
      const updates = meta[t].filter((c) => !pk[t].includes(c.col)).map((c) => `${q(c.col)} = excluded.${q(c.col)}`).join(", ");
      const r = await client.query(
        `insert into public.${q(t)} (${names}) select ${names} from ${q("stg_" + t)}
         on conflict (${keys}) do update set ${updates}`,
      );
      report.tables[t] = { csvRows: csv[t].records.length, expected: staged[t].length, saved: r.rowCount };
    }
    await client.query(`alter table public.${q(NOTIFY_TRIGGER[0])} enable trigger ${q(NOTIFY_TRIGGER[1])}`);

    // 8. Checks ---------------------------------------------------------------------------
    for (const t of TABLES) {
      const keys = pk[t].map(q).join(", ");
      const on = pk[t].map((k) => `s.${q(k)} = t.${q(k)}`).join(" and ");
      const diff = await client.query(
        `select count(*)::int n from ${q("stg_" + t)} s left join public.${q(t)} t on ${on}
         where t is null or row(s.*) is distinct from row(t.*)`,
      );
      if (diff.rows[0].n) report.problems.push(`${t}: ${diff.rows[0].n} rows differ from the CSV after saving.`);
      if (RECIPIENT_TABLES.has(t) && !ceoId) report.tables[t].skipped = csv[t].records.length;
      else if (report.tables[t].saved !== staged[t].length) report.problems.push(`${t}: saved ${report.tables[t].saved} of ${staged[t].length} rows.`);

      // Money: 2-decimal numeric columns summed from the CSV text (cents) and from the saved rows.
      // Skipped for notification tables (no money) and when rows were merged.
      const money = staged[t].length === csv[t].records.length ? meta[t].filter((c) => /^numeric\(\d+,2\)$/.test(c.type)) : [];
      for (const c of money) {
        const i = csv[t].header.indexOf(c.col);
        if (i < 0) continue;
        let csvCents = 0n;
        for (const r of csv[t].records) if (r[i].v.trim() !== "") csvCents += toCents(r[i].v);
        const db = await client.query(
          `select coalesce(sum(round(t.${q(c.col)} * 100)), 0)::text cents from public.${q(t)} t
           where (${keys}) in (select ${keys} from ${q("stg_" + t)})`,
        );
        const dbCents = BigInt(db.rows[0].cents);
        (report.tables[t].totals ??= {})[c.col] = (Number(csvCents) / 100).toFixed(2);
        if (!(RECIPIENT_TABLES.has(t) && !ceoId) && dbCents !== csvCents) {
          report.problems.push(`${t}.${c.col}: CSV total ${csvCents} cents, saved ${dbCents} cents.`);
        }
      }

      // V2 rows that are not in this export.
      const extra = await client.query(
        `select count(*)::int n from public.${q(t)} t where (${keys}) not in (select ${keys} from ${q("stg_" + t)})`,
      );
      report.tables[t].onlyInV2 = extra.rows[0].n;
    }

    if (args.prune) {
      for (const t of [...order].reverse()) {
        if (RECIPIENT_TABLES.has(t) && !ceoId) continue;
        if (SEEDED[t]) continue; // never prune reference lists
        const keys = pk[t].map(q).join(", ");
        const r = await client.query(`delete from public.${q(t)} where (${keys}) not in (select ${keys} from ${q("stg_" + t)})`);
        report.tables[t].pruned = r.rowCount;
      }
    }

    await client.query(
      `insert into public.audit_logs (actor_id, action, entity_type, entity_id, project_id, payload)
       values (null, 'gmea.migration.import', 'gmea_migration', null, null, $1::jsonb)`,
      [JSON.stringify({ mode: report.mode, tables: report.tables, notes: report.notes })],
    );

    // 9. Finish ---------------------------------------------------------------------------
    console.log("\nTable                                CSV rows   Saved   Only in V2   Money totals");
    for (const t of TABLES) {
      const r = report.tables[t];
      const totals = Object.entries(r.totals ?? {}).map(([k, v]) => `${k}=${v}`).join(" ");
      console.log(`${t.padEnd(36)} ${String(r.csvRows).padStart(8)} ${String(r.skipped ? "skip" : r.saved).padStart(7)} ${String(r.onlyInV2).padStart(12)}   ${totals}${r.pruned ? `  (pruned ${r.pruned})` : ""}`);
    }
    report.notes.forEach((n) => console.log(`Note: ${n}`));
    if (report.problems.length) {
      report.problems.forEach((p) => console.log(`PROBLEM: ${p}`));
      await client.query("rollback");
      report.result = "rolled back: checks failed";
      console.log("\nChecks failed. Nothing was saved.");
      process.exitCode = 1;
    } else if (args.commit) {
      await client.query("commit");
      report.result = "committed";
      console.log("\nAll checks passed. Saved.");
    } else {
      await client.query("rollback");
      report.result = "dry run: rolled back";
      console.log("\nAll checks passed. Dry run: nothing was saved. Run again with --commit to save.");
    }
  } catch (error) {
    await client.query("rollback").catch(() => {});
    report.result = `failed: ${error.message}`;
    throw error;
  } finally {
    await client.end();
    const out = path.join(args.dir, `import-report-${report.startedAt.replace(/[:.]/g, "-")}.json`);
    fs.writeFileSync(out, JSON.stringify(report, null, 2));
    console.log(`Report: ${out}`);
  }
}

main().catch((error) => {
  console.error(`\nStopped: ${error.message}`);
  process.exitCode = 1;
});
