// Bulk demo data: many projects at every stage, for every role, to test how the app
// handles volume (long lists, paging, phones). Runs as the second half of `npm run seed:demo`
// (after seed-demo.mjs has made the accounts and the catalog).
//
//   npm run seed:demo          accounts, demo projects, then 24 bulk projects (skipped if already there)
//   npm run seed:demo:reset    rebuild the demo projects and the bulk projects
// Directly: node --env-file=.env.local scripts/seed-bulk.mjs [--projects=40] [--reset] [--clear]
//
// Like seed-demo.mjs, every business record is created through the real RPCs, signed in as the
// right user, so the role and workflow checks run. The service role is used only to upload demo
// files and to delete bulk rows on --reset / --clear.
// Bulk projects are marked with the description "Bulk demo project." Bulk overhead entries
// have a reference number starting with "BULK-".

import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const password = process.env.DEMO_SEED_PASSWORD;
if (!url || !anonKey || !serviceKey || !password) {
  console.error("Missing Supabase env vars or DEMO_SEED_PASSWORD in .env.local.");
  process.exit(1);
}
const arg = (name) => process.argv.find((entry) => entry.startsWith(`--${name}=`))?.split("=")[1];
const PROJECT_COUNT = Math.max(1, Math.min(200, Number(arg("projects") ?? 24)));
const RESET = process.argv.includes("--reset");
const CLEAR = process.argv.includes("--clear");
const EMAIL_DOMAIN = "probuild.local";
const MARK = "Bulk demo project.";
const CONCURRENCY = 3;

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

// Helpers --------------------------------------------------------------------------------

async function signIn(username) {
  const client = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.signInWithPassword({ email: `${username}@${EMAIL_DOMAIN}`, password });
  if (error) throw new Error(`Sign-in ${username}: ${error.message}. Run npm run seed:demo first.`);
  client.userId = data.user.id;
  return client;
}

async function rpc(client, fn, args) {
  const { data, error } = await client.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data;
}

async function versionOf(client, table, id) {
  const { data, error } = await client.from(table).select("version").eq("id", id).single();
  if (error) throw new Error(`version ${table}: ${error.message}`);
  return data.version;
}

function manilaDate(offsetDays = 0) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(Date.now() + offsetDays * 86400000));
}

async function must(promise, label) {
  const { error } = await promise;
  if (error) throw new Error(`${label}: ${error.message}`);
}

// Seeded random, so a rerun with the same count builds the same data.
let seed = 20261208;
function rand() {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
}
const pick = (list) => list[Math.floor(rand() * list.length)];
const between = (min, max) => Math.floor(min + rand() * (max - min + 1));
const money = (value) => Math.round(value * 100) / 100;

const DEMO_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n" +
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 144]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);

async function uploadFile(bucket, path) {
  const { error } = await admin.storage.from(bucket).upload(path, DEMO_PDF, { contentType: "application/pdf", upsert: true });
  if (error) throw new Error(`upload ${path}: ${error.message}`);
}

/** Runs `task` over `items`, a few at a time. */
async function pool(items, size, task) {
  let next = 0;
  const results = [];
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index], index);
    }
  }));
  return results;
}

// Reset ------------------------------------------------------------------------------------

async function clearBulk() {
  const { data: projects } = await admin.from("projects").select("id").eq("description", MARK);
  const ids = (projects ?? []).map((project) => project.id);
  if (ids.length) {
    console.log(`Deleting ${ids.length} bulk projects`);
    for (let start = 0; start < ids.length; start += 20) {
      const chunk = ids.slice(start, start + 20);
      await must(admin.from("public_site_events").delete().in("project_id", chunk), "public site events");
      await must(admin.from("notifications").delete().in("project_id", chunk), "notifications");
      const { data: estimates } = await admin.from("estimates").select("id").in("project_id", chunk);
      const estimateIds = (estimates ?? []).map((estimate) => estimate.id);
      const { data: expenses } = await admin.from("expenses").select("id").in("project_id", chunk);
      const expenseIds = (expenses ?? []).map((expense) => expense.id);
      if (expenseIds.length) await must(admin.from("expense_allocations").delete().in("expense_id", expenseIds), "expense allocations");
      await must(admin.from("expenses").delete().in("project_id", chunk), "expenses");
      await must(admin.from("purchase_payments").delete().in("project_id", chunk), "payments");
      await must(admin.from("purchase_order_pos").delete().in("project_id", chunk), "PO files");
      await must(admin.from("purchase_deliveries").delete().in("project_id", chunk), "deliveries");
      await must(admin.from("purchase_orders").delete().in("project_id", chunk), "orders");
      await must(admin.from("purchase_requests").delete().in("project_id", chunk), "requests");
      await must(admin.from("progress_updates").delete().in("project_id", chunk), "progress");
      await must(admin.from("project_documents").delete().in("project_id", chunk), "documents");
      await must(admin.from("projects").update({ approved_estimate_id: null }).in("id", chunk), "unlink estimate");
      if (estimateIds.length) {
        await must(admin.from("estimate_files").delete().in("estimate_id", estimateIds), "estimate files");
        await must(admin.from("estimates").delete().in("id", estimateIds), "estimates");
      }
      await must(admin.from("audit_logs").delete().in("project_id", chunk), "audit");
      await must(admin.from("projects").delete().in("id", chunk), "projects");
    }
    for (const bucket of ["purchase-receipts", "expense-proofs"]) {
      for (const projectId of ids) {
        const { data: folders } = await admin.storage.from(bucket).list(projectId, { limit: 1000 });
        for (const folder of folders ?? []) {
          const { data: files } = await admin.storage.from(bucket).list(`${projectId}/${folder.name}`, { limit: 1000 });
          if (files?.length) await admin.storage.from(bucket).remove(files.map((file) => `${projectId}/${folder.name}/${file.name}`));
        }
      }
    }
  }
  const { data: overhead } = await admin.from("expenses").select("id").is("project_id", null).like("reference_no", "BULK-%");
  const overheadIds = (overhead ?? []).map((row) => row.id);
  if (overheadIds.length) {
    console.log(`Deleting ${overheadIds.length} bulk overhead entries`);
    await must(admin.from("audit_logs").delete().in("entity_id", overheadIds), "overhead audit");
    await must(admin.from("expenses").delete().in("id", overheadIds), "bulk overhead");
    for (const id of overheadIds) {
      const { data: files } = await admin.storage.from("expense-proofs").list(`overhead/${id}`, { limit: 100 });
      if (files?.length) await admin.storage.from("expense-proofs").remove(files.map((file) => `overhead/${id}/${file.name}`));
    }
  }
}

// Data -----------------------------------------------------------------------------------

const SURNAMES = ["Reyes", "Santos", "Garcia", "Mendoza", "Torres", "Flores", "Villanueva", "Ramos", "Castillo", "Aquino",
  "Navarro", "Salazar", "Domingo", "Pascual", "Soriano", "Mercado", "Gutierrez", "Manalo", "Ocampo", "Serrano",
  "Lim", "Tan", "Uy", "Go", "Sy", "Chua", "Ong", "Co", "Yap", "Dizon"];
const TYPES = ["Residence", "Townhouse", "Apartment", "Commercial Building", "Warehouse", "Clinic", "Restaurant",
  "Office Fit-out", "Duplex", "Bakery", "Dormitory", "Showroom"];
const PLACES = ["Antipolo City", "Cainta, Rizal", "Taytay, Rizal", "Marikina City", "Pasig City", "Quezon City",
  "San Mateo, Rizal", "Binangonan, Rizal", "Cebu City", "Mandaue City", "Lapu-Lapu City", "Talisay City"];
const SUPPLIERS = ["Antipolo Hardware", "Rizal Lumber", "Steelmasters Inc.", "Montalban Aggregates", "Wilcon Depot",
  "CW Home Depot", "Citi Hardware", "Mandaue Foam & Tiles", "AllHome Builders", "Big Ben Construction Supply"];
const PRIORITIES = ["low", "medium", "medium", "medium", "high", "high", "urgent"];
const UNPLANNED = [["Safety net (roll)", "roll"], ["Tie wire (kg)", "kg"], ["Common nails 4 inch", "kg"],
  ["Tarpaulin 10x20 ft", "pc"], ["Paint brush 4 inch", "pc"], ["GI wire #16", "kg"]];
const OVERHEAD = [["office_rent", "Office rent", 45000, 45000], ["admin_salaries", "Admin salaries", 58000, 66000],
  ["utilities", "Electricity", 7000, 11000], ["utilities", "Internet", 2999, 2999], ["utilities", "Water", 900, 1600],
  ["office_supplies", "Office supplies", 900, 4500], ["other_overhead", "Office repairs", 1500, 9000]];

/** BOQ from the demo catalog, scaled per project. */
function makeBoq(catalog, scale) {
  const line = (name, quantity) => {
    const entry = catalog.get(name);
    return { description: name, category: entry.category, unit: entry.unit, quantity: Math.max(1, Math.round(quantity * scale)),
      unit_cost: Number(entry.unit_cost), catalog_item_id: entry.id };
  };
  return [
    { item_no: "I", scope: "Concrete works", quantity: Math.round(60 * scale), unit: "cu.m", lines: [
      line("Portland cement (40 kg)", 500), line("Deformed bar 12mm x 6m", 380), line("Washed sand", 35),
      line("Gravel 3/4", 40), line("Marine plywood 3/4", 100), line("Mason (daily)", 140), line("Helper (daily)", 210),
    ] },
    { item_no: "II", scope: "Masonry works", quantity: Math.round(220 * scale), unit: "sqm", lines: [
      line("CHB 6 inch", 3500), line("Portland cement (40 kg)", 160), line("Mason (daily)", 70),
    ] },
    { item_no: "III", scope: "Tile works", quantity: Math.round(120 * scale), unit: "sqm", lines: [
      line("Floor tile 60x60", 130), line("Tile adhesive (25 kg)", 50), line("Helper (daily)", 35),
    ] },
    { item_no: "IV", scope: "Equipment", quantity: 1, unit: "lot", lines: [line("Backhoe rental", 6)] },
    { item_no: "V", scope: "Permits and fees", quantity: 1, unit: "lot", lines: [{ ...line("Building permit", 1), quantity: 1 }] },
  ];
}

// One project ------------------------------------------------------------------------------

/**
 * Stage mix by index: draft estimate, submitted estimate, returned estimate, then mostly active
 * projects with requests, orders, deliveries, payments, expenses and progress at every step.
 */
async function buildProject(ctx, spec, index) {
  const { ceo, estimators, sites, purchaser, accounting, catalog } = ctx;
  const estimator = estimators[index % estimators.length];
  const site = sites[index % sites.length];
  const scale = 0.5 + rand() * 1.5;
  const boq = makeBoq(catalog, scale);
  const direct = boq.flatMap((item) => item.lines).reduce((sum, row) => sum + row.quantity * row.unit_cost, 0);
  const startOffset = between(-150, 20);

  const projectId = await rpc(ceo, "create_project", {
    p_name: spec.name, p_location: spec.place, p_client_name: spec.client, p_description: MARK,
    p_budget_ceiling: Math.round(direct * (1.3 + rand() * 0.4) / 1000) * 1000,
    p_start_date: manilaDate(startOffset), p_end_date: manilaDate(startOffset + between(120, 360)),
    p_estimate_engineer_id: estimator.userId, p_vat_mode: "exclusive", p_vat_rate: 12,
  });
  const estimateId = await rpc(estimator, "save_estimate", {
    p_quote: {}, p_project_id: projectId, p_estimate_id: null, p_version: null, p_notes: "Bulk demo estimate.", p_boq: boq,
  });
  const stage = index % 8;
  if (stage === 0) return "draft estimate";
  await rpc(estimator, "submit_estimate", { p_id: estimateId, p_version: await versionOf(estimator, "estimates", estimateId) });
  if (stage === 1) return "estimate waiting for CEO";
  if (stage === 2) {
    await rpc(ceo, "review_estimate", { p_id: estimateId, p_version: await versionOf(ceo, "estimates", estimateId),
      p_decision: "return", p_reason: pick(["Labor looks low for this size.", "Check the tile quantity against the plan.", "Add scaffolding."]) });
    return "estimate returned";
  }
  await rpc(ceo, "review_estimate", { p_id: estimateId, p_version: await versionOf(ceo, "estimates", estimateId), p_decision: "approve", p_reason: "" });
  await rpc(ceo, "activate_project", { p_id: projectId, p_version: await versionOf(ceo, "projects", projectId), p_site_engineer_id: site.userId });

  const { data: lines } = await site.from("estimate_items").select("id, description, category, quantity, unit_cost, boq_item_id").eq("estimate_id", estimateId);
  const materials = lines.filter((row) => row.category === "materials");
  const laborLines = lines.filter((row) => row.category === "labor");

  // Purchase requests and orders at every stage.
  const steps = ["waiting_ceo", "needs_order", "price_pending", "upload_po", "issued_partial", "issued_credit", "settled", "settled"];
  let orderNo = 0;
  for (const [lineIndex, row] of materials.entries()) {
    const step = steps[(lineIndex + index) % steps.length];
    const quantity = Math.max(1, Math.round(Number(row.quantity) * (0.2 + rand() * 0.3)));
    const requestId = await rpc(site, "create_purchase_request", {
      p_project_id: projectId, p_estimate_item_id: row.id, p_item_name: "", p_unit: "", p_quantity: quantity,
      p_needed_by: manilaDate(between(-5, 21)), p_priority: pick(PRIORITIES), p_purchaser_id: purchaser.userId,
      p_notes: "", p_above_reason: "",
    });
    if (step === "waiting_ceo") continue;
    await rpc(ceo, "review_purchase_request", { p_id: requestId, p_version: await versionOf(ceo, "purchase_requests", requestId), p_decision: "approve", p_reason: "" });
    if (step === "needs_order") continue;

    orderNo += 1;
    const quote = `Q-${String(index + 1).padStart(3, "0")}-${orderNo}`;
    const price = money(Number(row.unit_cost) * (0.95 + rand() * 0.15));
    const orderId = await rpc(purchaser, "create_purchase_order", {
      p_request_id: requestId, p_quantity: quantity, p_supplier_name: pick(SUPPLIERS), p_quotation_ref: quote, p_unit_price: price, p_notes: "",
    });
    const v = () => versionOf(purchaser, "purchase_orders", orderId);
    if (step === "price_pending") continue;
    const { data: created } = await purchaser.from("purchase_orders").select("status, total_price").eq("id", orderId).single();
    if (created.status === "price_pending") {
      await rpc(ceo, "review_purchase_order", { p_id: orderId, p_version: await v(), p_decision: "approve", p_reason: "" });
    }
    if (step === "upload_po") continue;

    const total = Number(created.total_price);
    const credit = step === "issued_credit";
    const poPath = `${projectId}/${orderId}/po.pdf`;
    await uploadFile("purchase-receipts", poPath);
    await rpc(purchaser, "upload_order_po", {
      p_id: orderId, p_version: await v(), p_po_number: `PO-${quote}`, p_po_date: manilaDate(-between(3, 20)),
      p_payment_terms: credit ? "credit" : "pay_before_delivery", p_credit_days: credit ? 30 : null, p_downpayment: null,
      p_balance_due_date: credit ? manilaDate(between(-3, 25)) : null,
      p_file_path: poPath, p_file_name: `PO-${quote}.pdf`, p_mime_type: "application/pdf", p_replace_reason: "",
    });
    if (!credit) {
      const receipt = `${projectId}/${orderId}/receipt.pdf`;
      await uploadFile("purchase-receipts", receipt);
      await rpc(rand() < 0.5 ? purchaser : accounting, "record_order_payment", {
        p_id: orderId, p_version: await v(), p_amount: total, p_paid_on: manilaDate(-between(1, 15)), p_method: pick(["check", "bank_transfer", "cash"]),
        p_or_number: `OR-${quote}`, p_receipt_path: receipt, p_receipt_file_name: `OR-${quote}.pdf`, p_receipt_mime_type: "application/pdf", p_notes: "",
      });
    }
    const delivered = step === "settled" ? quantity : step === "issued_partial" ? Math.max(1, Math.floor(quantity / 2)) : 0;
    if (delivered > 0) {
      await rpc(site, "record_delivery", {
        p_order_id: orderId, p_order_version: await v(), p_delivery_date: manilaDate(-between(0, 10)),
        p_quantity: delivered, p_condition: rand() < 0.9 ? "good" : "partly_damaged", p_notes: "",
      });
    }
  }
  // A couple of unplanned site requests waiting for the CEO.
  for (let extra = 0; extra < between(1, 3); extra += 1) {
    const [name, unit] = pick(UNPLANNED);
    await rpc(site, "create_purchase_request", {
      p_project_id: projectId, p_estimate_item_id: null, p_item_name: name, p_unit: unit, p_quantity: between(2, 20),
      p_needed_by: manilaDate(between(0, 10)), p_priority: pick(PRIORITIES), p_purchaser_id: purchaser.userId, p_notes: "", p_above_reason: "",
    });
  }

  // Expenses: weekly labor (approved, waiting, returned), equipment and permits.
  const review = async (id, decision, reason = "") =>
    rpc(ceo, "review_expense", { p_id: id, p_version: await versionOf(ceo, "expenses", id), p_decision: decision, p_reason: reason });
  const addExpense = async (body) => {
    const id = randomUUID();
    const path = `${projectId}/${id}/proof.pdf`;
    await uploadFile("expense-proofs", path);
    await rpc(accounting, "save_expense", {
      p_id: id, p_version: null, p_project_id: projectId, p_period_start: null, p_period_end: null, p_payee: "", p_reference_no: "",
      p_description: "", p_notes: "", p_allocations: [], p_proof_path: path, p_proof_file_name: "proof.pdf",
      p_proof_mime_type: "application/pdf", p_worker_count: null, ...body,
    });
    return id;
  };
  const weeks = between(2, 6);
  for (let week = 0; week < weeks; week += 1) {
    const end = -1 - week * 7;
    const amount = between(45, 130) * 1000;
    const id = await addExpense({
      p_category: "labor", p_period_start: manilaDate(end - 6), p_period_end: manilaDate(end), p_amount: amount,
      p_expense_date: manilaDate(end + 1), p_reference_no: `PR-${index + 1}-${week + 1}`, p_worker_count: between(6, 24),
      p_proof_file_name: `Payroll week ${week + 1}.pdf`, p_allocations: [{ estimate_item_id: pick(laborLines).id, amount }],
    });
    if (week >= 2) await review(id, "approve");
    else if (week === 1 && rand() < 0.3) await review(id, "return", "Worker count does not match the payroll summary.");
  }
  const equipment = lines.find((row) => row.category === "equipment");
  const backhoe = await addExpense({
    p_category: "equipment", p_amount: between(1, 3) * 9500, p_expense_date: manilaDate(-between(1, 30)), p_payee: "Rizal Heavy Equipment",
    p_reference_no: `RHE-${index + 1}`, p_description: "Backhoe rental", p_allocations: [{ estimate_item_id: equipment.id }],
  });
  if (rand() < 0.5) await review(backhoe, "approve");
  const permit = lines.find((row) => row.category === "permits");
  const fee = await addExpense({
    p_category: "permits_misc", p_amount: between(2, 12) * 500, p_expense_date: manilaDate(-between(1, 40)), p_payee: "City Hall",
    p_reference_no: `OR-${index + 1}`, p_description: "Permit and clearance fees", p_allocations: [{ estimate_item_id: permit.id }],
  });
  if (rand() < 0.6) await review(fee, "approve");

  // Progress updates from the site engineer.
  let percent = 0;
  for (let update = 0; update < between(1, 4); update += 1) {
    percent = Math.min(95, percent + between(5, 25));
    await rpc(site, "create_progress_update", {
      p_project_id: projectId, p_progress_date: manilaDate(-30 + update * 9), p_overall_percent: percent,
      p_summary: pick(["Excavation and footings done.", "Columns and beams poured.", "CHB laying ongoing.", "Slab formworks ongoing.", "Tile setting started."]),
      p_remarks: rand() < 0.3 ? "Rain delayed work by one day." : null,
    });
  }
  return "active";
}

async function seedOverhead(ctx) {
  const { ceo, accounting } = ctx;
  let made = 0;
  for (let month = 0; month < 3; month += 1) {
    for (const [category, label, min, max] of OVERHEAD) {
      const id = randomUUID();
      const path = `overhead/${id}/proof.pdf`;
      await uploadFile("expense-proofs", path);
      const daysAgo = month * 30 + between(1, 25);
      await rpc(accounting, "save_expense", {
        p_id: id, p_version: null, p_project_id: null, p_category: category,
        p_period_start: category === "admin_salaries" ? manilaDate(-daysAgo - 14) : null,
        p_period_end: category === "admin_salaries" ? manilaDate(-daysAgo) : null,
        p_amount: between(min, max), p_expense_date: manilaDate(-daysAgo), p_payee: label, p_reference_no: `BULK-${month}-${made}`,
        p_description: `${label}, month ${month + 1}`, p_notes: "", p_allocations: [], p_proof_path: path,
        p_proof_file_name: "receipt.pdf", p_proof_mime_type: "application/pdf", p_worker_count: null,
      });
      made += 1;
      if (month > 0 || rand() < 0.4) {
        await rpc(ceo, "review_expense", { p_id: id, p_version: await versionOf(ceo, "expenses", id), p_decision: "approve", p_reason: "" });
      }
    }
  }
  return made;
}

// Main -------------------------------------------------------------------------------------

if (RESET || CLEAR) await clearBulk();
if (CLEAR) {
  console.log("Bulk demo data cleared.");
  process.exit(0);
}

const [ceo, engineer, engineer2, site1, site2, purchaser, accounting] = await Promise.all(
  ["ceo", "engineer", "engineer2", "site_engineer", "site_engineer2", "purchaser", "accounting"].map(signIn),
);
const { data: catalogRows } = await engineer.from("cost_catalog_items").select("id, name, category, unit, unit_cost");
const catalog = new Map((catalogRows ?? []).map((row) => [row.name, row]));
const needed = ["Portland cement (40 kg)", "Deformed bar 12mm x 6m", "Washed sand", "Gravel 3/4", "Marine plywood 3/4", "CHB 6 inch",
  "Floor tile 60x60", "Tile adhesive (25 kg)", "Mason (daily)", "Helper (daily)", "Backhoe rental", "Building permit"];
const missing = needed.filter((name) => !catalog.has(name));
if (missing.length) {
  console.error(`The cost catalog is missing: ${missing.join(", ")}. Run npm run seed:demo first.`);
  process.exit(1);
}

const { count: bulkCount } = await ceo.from("projects").select("id", { count: "exact", head: true }).eq("description", MARK);
if (bulkCount && !RESET) {
  console.log(`${bulkCount} bulk projects already exist. Use npm run seed:demo:reset to rebuild them.`);
  process.exit(0);
}
const { data: existing } = await ceo.from("projects").select("name");
const taken = new Set((existing ?? []).map((row) => row.name));
const specs = [];
for (let i = 0; specs.length < PROJECT_COUNT && i < PROJECT_COUNT * 20; i += 1) {
  const surname = SURNAMES[i % SURNAMES.length];
  const name = `${surname} ${TYPES[(i * 7) % TYPES.length]}`;
  if (taken.has(name)) continue;
  taken.add(name);
  specs.push({ name, client: `${pick(["Mr.", "Ms.", "Engr.", "Dr."])} ${surname}`, place: pick(PLACES) });
}

const ctx = { ceo, estimators: [engineer, engineer2], sites: [site1, site2], purchaser, accounting, catalog };
console.log(`Building ${specs.length} bulk projects, ${CONCURRENCY} at a time. This takes a few minutes.`);
const started = Date.now();
const outcomes = await pool(specs, CONCURRENCY, async (spec, index) => {
  try {
    const result = await buildProject(ctx, spec, index);
    console.log(`  ${String(index + 1).padStart(3)}. ${spec.name}: ${result}`);
    return result;
  } catch (error) {
    console.error(`  ${String(index + 1).padStart(3)}. ${spec.name}: FAILED, ${error.message}`);
    return "failed";
  }
});
const overhead = await seedOverhead(ctx);
const tally = outcomes.reduce((all, result) => ({ ...all, [result]: (all[result] ?? 0) + 1 }), {});
console.log(`Done in ${Math.round((Date.now() - started) / 1000)}s:`, tally, `+ ${overhead} operating expenses.`);
process.exit(0);
