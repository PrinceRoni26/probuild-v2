// Progress demo seed: one active project with 12 weeks of history, so the
// "Work done vs money spent" chart on the Progress tab has a real curve to show.
//
//   npm run seed:progress              create "Garcia Residence" (skips it if it exists)
//   npm run seed:progress -- --reset   delete ONLY that project, then rebuild it
//
// Needs the demo accounts from `npm run seed:demo` (ceo, engineer, site_engineer2,
// purchaser, accounting). Reads NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
// SUPABASE_SERVICE_ROLE_KEY and DEMO_SEED_PASSWORD from .env.local.
// The service role is used ONLY to look up account ids, upload the demo PO, receipt and
// payroll files, and --reset. Every business row is created through the real RPCs, signed in as
// each demo user, with past dates (progress and delivery dates may be in the past).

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
const RESET = process.argv.includes("--reset");
const EMAIL_DOMAIN = "probuild.local";
const PROJECT = "Garcia Residence";
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

// Helpers -------------------------------------------------------------------------------

function manilaDate(offsetDays = 0) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(Date.now() + offsetDays * 86400000));
}
async function signIn(username) {
  const client = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await client.auth.signInWithPassword({ email: `${username}@${EMAIL_DOMAIN}`, password });
  if (error) throw new Error(`Sign-in ${username}: ${error.message}. Run npm run seed:demo first.`);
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
async function must(promise, label) {
  const { error } = await promise;
  if (error) throw new Error(`${label}: ${error.message}`);
}
const DEMO_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n" +
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 144]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);
async function uploadPdf(bucket, path) {
  const { error } = await admin.storage.from(bucket).upload(path, DEMO_PDF, { contentType: "application/pdf", upsert: true });
  if (error) throw new Error(`upload ${path}: ${error.message}`);
}

async function accountIds() {
  const names = ["engineer", "site_engineer2"];
  const { data, error } = await admin.from("profiles").select("id, username").in("username", names);
  if (error) throw new Error(`profiles: ${error.message}`);
  const ids = Object.fromEntries((data ?? []).map((row) => [row.username, row.id]));
  for (const name of names) if (!ids[name]) throw new Error(`Account "${name}" not found. Run npm run seed:demo first.`);
  return ids;
}

async function resetProject() {
  const { data: projects } = await admin.from("projects").select("id").eq("name", PROJECT);
  const ids = (projects ?? []).map((project) => project.id);
  if (ids.length === 0) return;
  console.log(`Resetting ${PROJECT}`);
  await must(admin.from("public_site_events").delete().in("project_id", ids), "public site events");
  await must(admin.from("notifications").delete().in("project_id", ids), "notifications");
  await must(admin.from("projects").delete().in("id", ids), "projects");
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

// The story -----------------------------------------------------------------------------
// Started 12 weeks ago. Materials come in batches (one order with its own PO per batch, the PO
// three days before delivery); labor is entered weekly by Accounting and approved by the CEO.
// Early on, materials are bought ahead of the work, so "spent" runs ~10 points above "work
// done"; by now the two are back in step.

const MATERIALS = [
  // name, unit, planned qty, estimate unit cost, order price, supplier, batches [daysAgo delivered, qty]
  ["Portland cement (40 kg)", "bag", 600, 265, 262, "Antipolo Hardware", [[80, 100], [65, 100], [44, 50], [16, 100]]],
  ["Deformed bar 12mm x 6m", "pc", 450, 385, 381, "Steelmasters Inc.", [[72, 100], [65, 50], [51, 100], [30, 50]]],
  ["Washed sand", "cu.m", 40, 1450, 1450, "Montalban Aggregates", [[76, 25], [2, 15]]],
  ["Gravel 3/4", "cu.m", 45, 1650, 1620, "Montalban Aggregates", [[76, 30], [37, 15]]],
  ["Marine plywood 3/4", "sheet", 120, 1280, 1275, "Rizal Lumber", [[80, 60], [58, 30]]],
  ["CHB 6 inch", "pc", 4000, 18.5, 18.5, "Cainta Blocks", [[58, 500], [44, 1000], [30, 1000], [2, 500]]],
  ["Floor tile 60x60", "sqm", 150, 720, 705, "Tile Depot Marikina", [[23, 40], [9, 40]]],
  ["Tile adhesive (25 kg)", "bag", 60, 390, 385, "Tile Depot Marikina", [[16, 20]]],
];
const LABOR = [["Mason (daily)", "day", 240, 850], ["Helper (daily)", "day", 320, 600]];
const LABOR_BUDGET = LABOR.reduce((sum, [, , qty, cost]) => sum + qty * cost, 0);
const PO_LEAD_DAYS = 3;

const PROGRESS = [
  [84, 3, "Site cleared and staked out. Temporary fence and bodega up.", null],
  [77, 8, "Excavation for footings done. Gravel bedding laid.", null],
  [70, 13, "Footings poured. Column rebar for the ground floor tied.", "Rain stopped work for one day."],
  [63, 18, "Ground floor columns poured. Tie beams formed.", null],
  [56, 24, "Ground floor slab formworks and rebar in place.", null],
  [49, 29, "Ground floor slab poured. CHB walls started.", null],
  [42, 33, "CHB walls at 40%. Second floor column rebar delivered.", null],
  [35, 37, "CHB walls at 70%. Second floor columns started.", null],
  [28, 43, "Second floor beams and slab formworks.", null],
  [21, 50, "Second floor slab poured. Plastering on the ground floor.", "Crew raised to 14."],
  [14, 56, "Plastering at 60%. Roof framing started.", null],
  [7, 61, "Roof framing done. Floor tiling started on the ground floor.", null],
  [0, 66, "Ground floor tiling at 50%. Second floor plastering started.", null],
];

async function seed() {
  const ids = await accountIds();
  const ceo = await signIn("ceo");
  const estimator = await signIn("engineer");
  const site = await signIn("site_engineer2");
  const purchaser = await signIn("purchaser");
  const accounting = await signIn("accounting");

  const { data: existing } = await ceo.from("projects").select("id").eq("name", PROJECT);
  if (existing?.length) {
    console.log(`${PROJECT} already exists. Use --reset to rebuild it.`);
    return;
  }

  const projectId = await rpc(ceo, "create_project", {
    p_name: PROJECT, p_location: "Brgy. Dalig, Antipolo City", p_client_name: "Liza and Mark Garcia",
    p_description: "Progress demo: two-storey house, 12 weeks in.", p_budget_ceiling: 1800000,
    p_start_date: manilaDate(-86), p_end_date: manilaDate(95), p_estimate_engineer_id: ids.engineer,
    p_vat_mode: "exclusive", p_vat_rate: 12,
  });
  const boq = [
    { item_no: "I", scope: "Structure and masonry", quantity: 180, unit: "sqm", lines: [
      ...MATERIALS.slice(0, 6).map(([name, unit, qty, cost]) => ({ description: name, category: "materials", unit, quantity: qty, unit_cost: cost })),
      ...LABOR.map(([name, unit, qty, cost]) => ({ description: name, category: "labor", unit, quantity: qty, unit_cost: cost })),
    ] },
    { item_no: "II", scope: "Tile works (floor)", quantity: 150, unit: "sqm", lines:
      MATERIALS.slice(6).map(([name, unit, qty, cost]) => ({ description: name, category: "materials", unit, quantity: qty, unit_cost: cost })) },
  ];
  const estimateId = await rpc(estimator, "save_estimate", {
    p_project_id: projectId, p_estimate_id: null, p_version: null, p_quote: {},
    p_notes: "Structure, masonry and floor tiles.", p_boq: boq,
  });
  await rpc(estimator, "submit_estimate", { p_id: estimateId, p_version: await versionOf(estimator, "estimates", estimateId) });
  await rpc(ceo, "review_estimate", { p_id: estimateId, p_version: await versionOf(ceo, "estimates", estimateId), p_decision: "approve", p_reason: "" });
  await rpc(ceo, "activate_project", { p_id: projectId, p_version: await versionOf(ceo, "projects", projectId), p_site_engineer_id: ids.site_engineer2 });

  const { data: items } = await site.from("estimate_items").select("id, description").eq("estimate_id", estimateId);
  const itemId = (name) => items.find((row) => row.description === name).id;
  const { data: buyer } = await purchaser.auth.getUser();

  let poNo = 100;
  for (const [index, [name, , , , price, supplier, batches]] of MATERIALS.entries()) {
    const requested = batches.reduce((sum, [, quantity]) => sum + quantity, 0);
    const requestId = await rpc(site, "create_purchase_request", {
      p_project_id: projectId, p_estimate_item_id: itemId(name), p_item_name: "", p_unit: "", p_quantity: requested,
      p_needed_by: manilaDate(7), p_priority: "medium", p_purchaser_id: buyer.user.id, p_notes: "Delivered in batches.", p_above_reason: "",
    });
    await rpc(ceo, "review_purchase_request", { p_id: requestId, p_version: await versionOf(ceo, "purchase_requests", requestId), p_decision: "approve", p_reason: "" });
    for (const [batchIndex, [daysAgo, quantity]] of batches.entries()) {
      poNo += 1;
      const quote = `GR-${index + 1}${String.fromCharCode(65 + batchIndex)}`;
      const orderId = await rpc(purchaser, "create_purchase_order", {
        p_request_id: requestId, p_quantity: quantity, p_supplier_name: supplier, p_quotation_ref: quote, p_unit_price: price, p_notes: "",
      });
      const v = () => versionOf(purchaser, "purchase_orders", orderId);
      const { data: created } = await purchaser.from("purchase_orders").select("status, total_price").eq("id", orderId).single();
      if (created.status === "price_pending") {
        await rpc(ceo, "review_purchase_order", { p_id: orderId, p_version: await v(), p_decision: "approve", p_reason: "" });
      }
      const poDay = daysAgo + PO_LEAD_DAYS;
      const poPath = `${projectId}/${orderId}/demo-po.pdf`;
      await uploadPdf("purchase-receipts", poPath);
      await rpc(purchaser, "upload_order_po", {
        p_id: orderId, p_version: await v(), p_po_number: `GR-PO-${poNo}`, p_po_date: manilaDate(-poDay),
        p_payment_terms: "credit", p_credit_days: 30, p_downpayment: null, p_balance_due_date: manilaDate(-poDay + 30),
        p_file_path: poPath, p_file_name: `GR-PO-${poNo}.pdf`, p_mime_type: "application/pdf", p_replace_reason: "",
      });
      // Accounting paid the orders whose 30-day term has run out; newer ones stay unpaid.
      if (poDay >= 30) {
        const receiptPath = `${projectId}/${orderId}/demo-receipt-1.pdf`;
        await uploadPdf("purchase-receipts", receiptPath);
        await rpc(accounting, "record_order_payment", {
          p_id: orderId, p_version: await v(), p_amount: Number(created.total_price), p_paid_on: manilaDate(-poDay + 28),
          p_method: "check", p_or_number: `OR-${quote}`, p_receipt_path: receiptPath, p_receipt_file_name: "official-receipt.pdf",
          p_receipt_mime_type: "application/pdf", p_notes: "Paid within terms",
        });
      }
      await rpc(site, "record_delivery", {
        p_order_id: orderId, p_order_version: await v(), p_delivery_date: manilaDate(-daysAgo),
        p_quantity: quantity, p_condition: "good", p_notes: "",
      });
    }
    console.log(`  ${name}: ${batches.length} orders`);
  }

  // Weekly labor, entered by Accounting and approved by the CEO; it follows the work done.
  const laborLines = LABOR.map(([name, , qty, cost]) => ({ id: itemId(name), share: (qty * cost) / LABOR_BUDGET }));
  let previous = 0;
  for (const [daysAgo, percent] of PROGRESS) {
    const amount = Math.round((LABOR_BUDGET * (percent - previous)) / 100);
    previous = percent;
    const id = randomUUID();
    const proofPath = `${projectId}/${id}/demo-proof.pdf`;
    const { error } = await admin.storage.from("expense-proofs").upload(proofPath, DEMO_PDF, { contentType: "application/pdf", upsert: true });
    if (error) throw new Error(`upload ${proofPath}: ${error.message}`);
    const first = Math.round(amount * laborLines[0].share);
    await rpc(accounting, "save_expense", {
      p_id: id, p_version: null, p_project_id: projectId, p_category: "labor",
      p_period_start: manilaDate(-(daysAgo + 6)), p_period_end: manilaDate(-daysAgo),
      p_amount: amount, p_expense_date: manilaDate(-daysAgo), p_payee: "", p_reference_no: `GR-PAY-${84 - daysAgo}`,
      p_description: "", p_notes: "", p_worker_count: Math.max(4, Math.round(amount / 4200)),
      p_allocations: [{ estimate_item_id: laborLines[0].id, amount: first }, { estimate_item_id: laborLines[1].id, amount: amount - first }],
      p_proof_path: proofPath, p_proof_file_name: "Payroll summary.pdf", p_proof_mime_type: "application/pdf",
    });
    await rpc(ceo, "review_expense", { p_id: id, p_version: await versionOf(ceo, "expenses", id), p_decision: "approve", p_reason: "" });
  }
  console.log(`  Labor: ${PROGRESS.length} weekly entries, approved`);

  for (const [daysAgo, percent, summary, remarks] of PROGRESS) {
    await rpc(site, "create_progress_update", {
      p_project_id: projectId, p_progress_date: manilaDate(-daysAgo), p_overall_percent: percent, p_summary: summary, p_remarks: remarks,
    });
  }
  console.log(`Seeded ${PROJECT}: 12 weeks of orders, labor and progress updates.`);
}

if (RESET) await resetProject();
await seed();
process.exit(0);
