// Cost catalog seed: puts back the catalog items the demo, the VACK and the LayDerm quotations use, e.g. after
// `npm run clear:all` emptied the catalog. Items that already exist (same name and unit) are left
// as they are. Items people added by hand in the app cannot be restored by this script.
//
//   npm run seed:catalog
//
// Saved through the real save_catalog_item RPC, signed in as the estimator (engineer).
// Reads NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and DEMO_SEED_PASSWORD from .env.local.

import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const password = process.env.DEMO_SEED_PASSWORD;
if (!url || !anonKey || !password) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY or DEMO_SEED_PASSWORD in .env.local.");
  process.exit(1);
}
const load = async (file) => JSON.parse(await readFile(new URL(`./demo-data/${file}`, import.meta.url), "utf8")).items;

// VACK quotation items (from migration 20261207000005), the LayDerm clinic quotation (2026-12-04),
// then the demo items used by seed-demo.mjs.
const items = [
  ...(await load("vack-catalog.json")),
  ...(await load("layderm-catalog.json")),
  ...(await load("demo-catalog.json")).map(([name, category, unit, unit_cost]) => ({
    name, category, unit, unit_cost, owner_supplied: false,
    work_type: category === "labor" ? "Labor" : category === "equipment" ? "Equipment" : "General",
  })),
];

const client = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
const { error: signInError } = await client.auth.signInWithPassword({ email: "engineer@probuild.local", password });
if (signInError) throw new Error(`Sign-in engineer: ${signInError.message}`);

const { data: existing, error } = await client.from("cost_catalog_items")
  .select("id, version, name, category, unit, unit_cost, is_active, work_type, owner_supplied");
if (error) throw new Error(`catalog: ${error.message}`);
// Repair: an earlier version of this seed saved units with a doubled quote ("eqp''t day"). Fix them in place
// instead of adding a second copy.
for (const row of existing.filter((item) => item.unit.includes("''"))) {
  const unit = row.unit.replaceAll("''", "'");
  const { error: fixError } = await client.rpc("save_catalog_item", {
    p_id: row.id, p_version: row.version, p_name: row.name, p_category: row.category, p_unit: unit, p_unit_cost: row.unit_cost,
    p_is_active: row.is_active, p_work_type: row.work_type, p_owner_supplied: row.owner_supplied,
  });
  if (fixError) throw new Error(`fix unit of ${row.name}: ${fixError.message}`);
  console.log(`Fixed the unit of ${row.name}: ${row.unit} -> ${unit}`);
  row.unit = unit;
}
const have = new Set(existing.map((item) => `${item.name.toLowerCase()}|${item.unit.toLowerCase()}`));

let added = 0;
for (const item of items) {
  const key = `${item.name.toLowerCase()}|${item.unit.toLowerCase()}`;
  if (have.has(key)) continue;
  const { error: saveError } = await client.rpc("save_catalog_item", {
    p_id: null, p_version: null, p_name: item.name, p_category: item.category, p_unit: item.unit, p_unit_cost: item.unit_cost,
    p_is_active: true, p_work_type: item.work_type, p_owner_supplied: item.owner_supplied,
  });
  if (saveError) throw new Error(`save_catalog_item ${item.name}: ${saveError.message}`);
  have.add(key);
  added += 1;
}
console.log(`Cost catalog: added ${added} items, ${items.length - added} were already there.`);
process.exit(0);
