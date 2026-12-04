#!/usr/bin/env node
// GMEA data export: old ProBuild database -> CSV files for scripts/gmea-import.mjs (D-043).
// Read-only. Uses the Supabase CLI login (no keys from the old project's .env).
//
//   node scripts/gmea-export.mjs --ref <old-project-ref> [--out migration-input]
//
// Writes <table>.csv for the 21 gmea_* tables and row-counts.json. Every value is cast to
// text inside Postgres (exact digits, Postgres array/JSON/timestamp text), written quoted;
// NULL is written as an unquoted empty cell, which the import reads back as NULL.

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import os from "node:os";

const TABLES = [
  "gmea_projects", "gmea_expenses", "gmea_collections", "gmea_collection_receipts",
  "gmea_expense_notifications", "gmea_partners", "gmea_expense_options", "gmea_operation_expenses",
  "gmea_rental_equipment", "gmea_rentals", "gmea_rental_items", "gmea_rental_workers",
  "gmea_rental_worker_assignments", "gmea_rental_payments", "gmea_rental_expense_categories",
  "gmea_rental_expenses", "gmea_rental_expense_notifications", "gmea_rental_historical_income",
  "gmea_rental_history_import_ledger", "gmea_rental_income_imports", "gmea_rental_customer_income",
];

function parseArgs(argv) {
  const args = { ref: null, out: "migration-input" };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--ref") args.ref = argv[++i];
    else if (argv[i] === "--out") args.out = argv[++i];
    else throw new Error(`Unknown option: ${argv[i]}`);
  }
  if (!args.ref || !/^[a-z0-9]{20}$/.test(args.ref)) throw new Error("Pass --ref <project-ref> (20 lowercase letters/digits).");
  return args;
}

const cli = path.join(process.cwd(), "node_modules", "supabase", "dist", "supabase.js");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gmea-export-"));
const q = (id) => `"${id.replace(/"/g, '""')}"`;

/** Runs one read-only statement on the given project and returns its rows. */
function query(ref, sql) {
  const file = path.join(tmp, "q.sql");
  fs.writeFileSync(file, sql);
  const out = execFileSync(process.execPath,
    [cli, "db", "query", `--remote=${ref}`, "--read-only", "--output-format", "json", "-f", file],
    { encoding: "utf8", maxBuffer: 1024 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
  const parsed = JSON.parse(out.slice(out.indexOf("{")));
  if (!Array.isArray(parsed.rows)) throw new Error(`Unexpected CLI output: ${out.slice(0, 300)}`);
  return parsed.rows;
}

const cell = (v) => (v === null ? "" : `"${String(v).replace(/"/g, '""')}"`);

function main() {
  const args = parseArgs(process.argv.slice(2));
  fs.mkdirSync(args.out, { recursive: true });

  const cols = query(args.ref, `select table_name::text as t, column_name::text as c
    from information_schema.columns where table_schema = 'public' and table_name like 'gmea\\_%'
    order by table_name, ordinal_position`);
  const byTable = {};
  for (const r of cols) (byTable[r.t] ??= []).push(r.c);
  const missing = TABLES.filter((t) => !byTable[t]);
  if (missing.length) throw new Error(`Not in the source database: ${missing.join(", ")}`);
  const extra = Object.keys(byTable).filter((t) => !TABLES.includes(t));
  if (extra.length) console.log(`Note: not exported (not part of the migration): ${extra.join(", ")}`);

  const counts = {};
  for (const t of TABLES) {
    const names = byTable[t];
    const rows = query(args.ref, `select ${names.map((c) => `${q(c)}::text as ${q(c)}`).join(", ")}
      from public.${q(t)} order by 1`);
    const [{ n }] = query(args.ref, `select count(*)::int as n from public.${q(t)}`);
    if (rows.length !== n) throw new Error(`${t}: exported ${rows.length} rows but the table has ${n}.`);
    const lines = [names.map(cell).join(",")];
    for (const r of rows) lines.push(names.map((c) => cell(r[c])).join(","));
    fs.writeFileSync(path.join(args.out, `${t}.csv`), lines.join("\r\n") + "\r\n", "utf8");
    counts[t] = n;
    console.log(`${t.padEnd(36)} ${String(n).padStart(7)} rows`);
  }
  fs.writeFileSync(path.join(args.out, "row-counts.json"),
    JSON.stringify({ project: args.ref, exportedAt: new Date().toISOString(), counts }, null, 2));
  console.log(`\nWrote ${TABLES.length} CSV files and row-counts.json to ${args.out}`);
}

try { main(); } catch (e) { console.error(`Export failed: ${e.message}`); process.exitCode = 1; }
finally { fs.rmSync(tmp, { recursive: true, force: true }); }
