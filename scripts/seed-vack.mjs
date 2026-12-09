// Loads the VACK Phase 2 quotation (BOQ + DE tabs) as a real project and estimate.
//
//   npm run seed:vack
//
// Creates "VACK- 4 STOREY COMMERCIAL BUILDING" (CEO), then Julito Ochia (engineer2, estimator)
// saves the estimate: 9 BOQ items, 56 lines with locations, 10% + 10% indirect costs, the
// ₱18,404.16 discount, exclusions and terms. Lines are linked to the cost catalog items loaded by
// migration 20261207000005 (re-added from demo-data/vack-catalog.json if missing). Skips if the project already
// exists. Data: demo-data/vack-phase2.json.
// Same env as seed:demo (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, DEMO_SEED_PASSWORD).

import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const password = process.env.DEMO_SEED_PASSWORD;
if (!url || !anonKey || !password) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY or DEMO_SEED_PASSWORD in .env.local.");
  process.exit(1);
}
const data = JSON.parse(await readFile(new URL("./demo-data/vack-phase2.json", import.meta.url), "utf8"));

async function signIn(username) {
  const client = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await client.auth.signInWithPassword({ email: `${username}@probuild.local`, password });
  if (error) throw new Error(`Sign-in ${username}: ${error.message}`);
  return client;
}
async function rpc(client, fn, args) {
  const { data: result, error } = await client.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return result;
}
const manilaDate = (offsetDays) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(Date.now() + offsetDays * 86400000));

const ceo = await signIn("ceo");
const estimator = await signIn("engineer2");
const { data: existing } = await ceo.from("projects").select("id").eq("name", data.project.name).maybeSingle();
if (existing) {
  console.log(`"${data.project.name}" already exists. Delete it (npm run clear:demo) to load it again.`);
  process.exit(0);
}
const { data: me } = await estimator.auth.getUser();

// Catalog ids by name + unit (lowercase), so each line links to its catalog item.
const { data: catalog, error: catalogError } = await estimator.from("cost_catalog_items").select("id, name, unit");
if (catalogError) throw new Error(`catalog: ${catalogError.message}`);
// Put back any VACK catalog item that is missing (e.g. after `npm run clear:all`), as the estimator.
const vackCatalog = JSON.parse(await readFile(new URL("./demo-data/vack-catalog.json", import.meta.url), "utf8")).items;
const have = new Set(catalog.map((item) => `${item.name.toLowerCase()}|${item.unit.toLowerCase()}`));
let added = 0;
for (const item of vackCatalog) {
  const key = `${item.name.toLowerCase()}|${item.unit.toLowerCase()}`;
  if (have.has(key)) continue;
  const id = await rpc(estimator, "save_catalog_item", {
    p_id: null, p_version: null, p_name: item.name, p_category: item.category, p_unit: item.unit, p_unit_cost: item.unit_cost,
    p_is_active: true, p_work_type: item.work_type, p_owner_supplied: item.owner_supplied,
  });
  catalog.push({ id, name: item.name, unit: item.unit });
  have.add(key);
  added += 1;
}
if (added) console.log(`Added ${added} VACK items back to the cost catalog.`);
const catalogId = new Map(catalog.map((item) => [`${item.name.toLowerCase()}|${item.unit.toLowerCase()}`, item.id]));
const missing = new Set();

const projectId = await rpc(ceo, "create_project", {
  p_name: data.project.name, p_location: data.project.location, p_client_name: data.project.client,
  p_description: `Loaded from ${data.source}.`, p_budget_ceiling: data.project.budget,
  p_start_date: manilaDate(14), p_end_date: manilaDate(74), p_estimate_engineer_id: me.user.id,
  p_vat_mode: "exclusive", p_vat_rate: 12,
});

const boq = data.boq.map((item) => ({
  item_no: item.item_no, scope: item.scope, quantity: item.quantity, unit: item.unit, notes: "",
  lines: item.lines.map((line) => {
    const id = catalogId.get(`${line.name.toLowerCase()}|${line.unit.toLowerCase()}`) ?? null;
    if (!id) missing.add(`${line.name} (${line.unit})`);
    return {
      description: line.name, category: line.category, unit: line.unit, quantity: line.quantity,
      unit_cost: line.unit_cost, catalog_item_id: id, notes: line.note ?? "", location: line.location,
    };
  }),
}));
const estimateId = await rpc(estimator, "save_estimate", {
  p_project_id: projectId, p_estimate_id: null, p_version: null, p_notes: "", p_boq: boq, p_quote: data.quote,
});

const { data: saved } = await estimator.from("estimates").select("total").eq("id", estimateId).single();
const lines = boq.reduce((sum, item) => sum + item.lines.length, 0);
console.log(`Loaded ${data.project.name}: ${boq.length} BOQ items, ${lines} lines, direct cost ₱${Number(saved.total).toLocaleString("en-PH", { minimumFractionDigits: 2 })}.`);
console.log("Quotation (10% + 10%, less discount) should show ₱4,263,764.16 total and ₱4,245,360.00 grand total, like the Excel.");
if (missing.size) console.log(`Not found in the catalog (saved as plain lines): ${[...missing].join(", ")}`);
