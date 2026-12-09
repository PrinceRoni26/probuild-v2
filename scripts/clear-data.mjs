// Clears ALL business data so the app starts empty for a demo.
//
//   npm run clear:demo              asks you to type the Supabase project ref to confirm
//   npm run clear:demo -- --yes     no prompt (for scripts)
//   npm run clear:all               also deletes the cost catalog and all GMEA data: only accounts remain
//
// Deletes: projects, estimates (items, BOQ, files), purchase requests/orders/POs/
// deliveries/payments, overtime requests, progress updates, project documents,
// expenses (project and overhead), notifications, the public site feed, their audit rows, and every file in
// the project storage buckets. This includes records made by hand, not just seeded ones.
//
// Keeps: user accounts and profiles, push subscriptions, the cost catalog (and its
// audit rows), and all GMEA tables. With --all (npm run clear:all) the cost catalog and every GMEA
// record go too; only accounts, profiles, push subscriptions and the GMEA dropdown option lists
// (expense options, rental expense categories, which the GMEA forms need) are kept.
//
// This is admin tooling for a demo database only. It hard-deletes financial records,
// which the app itself never does. Run `npm run seed:demo` afterwards to load demo data.
//
// Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from .env.local.

import { createInterface } from "node:readline/promises";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local.");
  process.exit(1);
}
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const projectRef = new URL(url).host.split(".")[0];

// Children before parents (foreign keys). estimate_items and estimate_boq_items go
// with their estimate (on delete cascade).
const TABLES = [
  "public_site_events",
  "notifications",
  "expense_allocations",
  "expenses",
  "purchase_payments",
  "purchase_order_pos",
  "purchase_deliveries",
  "purchase_orders",
  "purchase_request_photos",
  "purchase_requests",
  "overtime_requests",
  "progress_updates",
  "project_documents",
  "estimate_files",
  "estimates",
  "projects",
];
const ALL = process.argv.includes("--all");
// --all: GMEA records (children before parents) and the cost catalog. Key column when it is not "id".
const EXTRA_TABLES = [
  "gmea_collection_receipts", "gmea_expense_notifications", "gmea_expenses", "gmea_collections", "gmea_partners",
  "gmea_rental_expense_notifications", "gmea_rental_expenses", "gmea_rental_items", "gmea_rental_payments",
  "gmea_rental_worker_assignments", "gmea_rentals", "gmea_rental_workers", "gmea_rental_equipment",
  "gmea_rental_customer_income", "gmea_rental_historical_income", "gmea_rental_history_import_ledger",
  "gmea_rental_income_imports", "gmea_operation_expenses", "gmea_projects", "cost_catalog_items",
];
const KEY = { gmea_rental_income_imports: "source_hash" };
if (ALL) TABLES.push(...EXTRA_TABLES);
const AUDIT_ENTITY_TYPES = [
  "project", "estimate", "estimate_file", "purchase_request", "purchase_order", "purchase_delivery",
  "purchase_payment", "progress_update", "project_document", "expense", "site_request", "overtime_request",
  ...(ALL ? ["cost_catalog_item"] : []),
];
const BUCKETS = ["project-documents", "purchase-receipts", "estimate-files", "expense-proofs", "site-request-photos"];

async function count(table) {
  const { count: total, error } = await admin.from(table).select(KEY[table] ?? "id", { count: "exact", head: true });
  if (error) throw new Error(`count ${table}: ${error.message}`);
  return total ?? 0;
}

async function must(promise, label) {
  const { error } = await promise;
  if (error) throw new Error(`${label}: ${error.message}`);
}

/** Every object path in a bucket, walking folders (entries with no id are folders). */
async function listAll(bucket, prefix = "") {
  const paths = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await admin.storage.from(bucket).list(prefix, { limit: 1000, offset });
    if (error) {
      if (/not found/i.test(error.message)) return paths;
      throw new Error(`list ${bucket}/${prefix}: ${error.message}`);
    }
    for (const entry of data) {
      const path = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.id) paths.push(path);
      else paths.push(...(await listAll(bucket, path)));
    }
    if (data.length < 1000) return paths;
  }
}

async function confirm(summary) {
  if (process.argv.includes("--yes")) return true;
  console.log(`\nSupabase project: ${projectRef}`);
  console.log("This permanently deletes ALL business data (not only seeded demo data):");
  for (const [name, total] of summary) console.log(`  ${name.padEnd(24)} ${total}`);
  console.log(ALL ? "Only accounts are kept (and the GMEA dropdown option lists). This cannot be undone.\n"
    : "Accounts, the cost catalog and GMEA data are kept. This cannot be undone.\n");
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`Type the project ref (${projectRef}) to continue: `);
  rl.close();
  return answer.trim() === projectRef;
}

const summary = [];
for (const table of TABLES) summary.push([table, await count(table)]);
const files = {};
for (const bucket of BUCKETS) {
  files[bucket] = await listAll(bucket);
  summary.push([`files: ${bucket}`, files[bucket].length]);
}

if (!(await confirm(summary))) {
  console.log("Cancelled. Nothing was deleted.");
  process.exit(1);
}

// Projects point at their approved estimate; unlink so estimates can go first.
await must(admin.from("projects").update({ approved_estimate_id: null }).not("approved_estimate_id", "is", null), "unlink approved estimates");
for (const table of TABLES) {
  await must(admin.from(table).delete().not(KEY[table] ?? "id", "is", null), table);
  console.log(`cleared ${table}`);
}
await must(admin.from("audit_logs").delete().or(`project_id.not.is.null,entity_type.in.(${AUDIT_ENTITY_TYPES.join(",")})`), "audit_logs");
console.log("cleared audit_logs (business rows)");

for (const bucket of BUCKETS) {
  const paths = files[bucket];
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await admin.storage.from(bucket).remove(paths.slice(i, i + 100));
    if (error) throw new Error(`remove ${bucket}: ${error.message}`);
  }
  if (paths.length) console.log(`removed ${paths.length} files from ${bucket}`);
}

console.log("Done. Run `npm run seed:fresh` (or `npm run seed:demo`) to load the demo data again.");
process.exit(0);
