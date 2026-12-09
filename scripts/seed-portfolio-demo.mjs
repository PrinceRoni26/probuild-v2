// Portfolio demo seed: 14 small active projects in different states, so the CEO dashboard's
// "Work done vs budget spent" chart (D-126) and "Money spent per week" show many projects.
//
//   npm run seed:portfolio              create the 14 projects (skips any that exist)
//   npm run seed:portfolio -- --reset   delete ONLY these demo projects, then rebuild them
//   npm run seed:portfolio -- --clear   delete them and stop
//
// Needs the demo accounts from `npm run seed:demo`. Reads NEXT_PUBLIC_SUPABASE_URL,
// NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY and DEMO_SEED_PASSWORD from .env.local.
// Every business row goes through the real RPCs, signed in as each demo user. The service role is
// used only to look up account ids, upload demo PO / payroll files, and --reset / --clear.
// These projects are marked with the description "Portfolio demo project."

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
const CLEAR = process.argv.includes("--clear");
const EMAIL_DOMAIN = "probuild.local";
const MARK = "Portfolio demo project.";
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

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
async function upload(bucket, path) {
  const { error } = await admin.storage.from(bucket).upload(path, DEMO_PDF, { contentType: "application/pdf", upsert: true });
  if (error) throw new Error(`upload ${path}: ${error.message}`);
}

async function clearProjects() {
  const { data: projects } = await admin.from("projects").select("id").eq("description", MARK);
  const ids = (projects ?? []).map((project) => project.id);
  if (ids.length === 0) return;
  console.log(`Deleting ${ids.length} portfolio demo projects`);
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

// name, location, budget (₱, cost estimate), work done % (null = no update yet), budget spent %, days since start
const PROJECTS = [
  ["Reyes Townhouse", "Marikina Heights, Marikina", 2_400_000, 22, 41, 50],
  ["Dela Cruz Bungalow", "Brgy. San Isidro, Cainta", 1_350_000, 35, 48, 60],
  ["Villanueva Duplex", "Taytay, Rizal", 3_100_000, 18, 27, 40],
  ["Mendoza Clinic Fit-out", "Shaw Blvd., Mandaluyong", 950_000, 54, 61, 45],
  ["Bautista Two-Storey", "Brgy. Dalig, Antipolo", 2_750_000, 40, 46, 70],
  ["Aquino Rest House", "Tanay, Rizal", 1_600_000, 63, 66, 90],
  ["Ramos Warehouse Extension", "Pasig Ext., Pasig", 4_200_000, 28, 30, 55],
  ["Castillo Apartment (4 doors)", "San Mateo, Rizal", 3_600_000, 47, 45, 80],
  ["Navarro Kitchen Renovation", "Kapitolyo, Pasig", 480_000, 80, 78, 35],
  ["Fernandez Roof Deck", "Teachers Village, QC", 720_000, 12, 11, 20],
  ["Torres Commercial Space", "Ortigas Ave. Ext., Cainta", 2_200_000, 58, 36, 75],
  ["Gonzales Perimeter Fence", "Antipolo City", 380_000, 70, 49, 30],
  ["Lim Office Partition", "Eastwood, QC", 640_000, null, 15, 10],
  ["Ocampo Farm House", "Baras, Rizal", 1_900_000, 6, 8, 15],
];
const MATERIAL = ["Portland cement (40 kg)", "bag", 265, "Antipolo Hardware"];
const LABOR = ["Mason (daily)", "day", 850];
const MATERIAL_SHARE = 0.75; // of the cost budget, and of what is spent

async function seedOne(clients, ids, [name, location, budget, done, spent, age], index) {
  const { ceo, estimator, purchaser, accounting, buyerId } = clients;
  const site = index % 2 ? clients.site2 : clients.site1;
  const siteId = index % 2 ? ids.site_engineer2 : ids.site_engineer;

  const materialQty = Math.round((budget * MATERIAL_SHARE) / MATERIAL[2]);
  const laborQty = Math.round((budget * (1 - MATERIAL_SHARE)) / LABOR[2]);
  const projectId = await rpc(ceo, "create_project", {
    p_name: name, p_location: location, p_client_name: `${name.split(" ")[0]} family`,
    p_description: MARK, p_budget_ceiling: Math.round(budget * 1.35),
    p_start_date: manilaDate(-age), p_end_date: manilaDate(120), p_estimate_engineer_id: ids.engineer,
    p_vat_mode: "exclusive", p_vat_rate: 12,
  });
  const estimateId = await rpc(estimator, "save_estimate", {
    p_project_id: projectId, p_estimate_id: null, p_version: null, p_quote: {}, p_notes: "",
    p_boq: [{ item_no: "I", scope: "General works", quantity: 1, unit: "lot", lines: [
      { description: MATERIAL[0], category: "materials", unit: MATERIAL[1], quantity: materialQty, unit_cost: MATERIAL[2] },
      { description: LABOR[0], category: "labor", unit: LABOR[1], quantity: laborQty, unit_cost: LABOR[2] },
    ] }],
  });
  await rpc(estimator, "submit_estimate", { p_id: estimateId, p_version: await versionOf(estimator, "estimates", estimateId) });
  await rpc(ceo, "review_estimate", { p_id: estimateId, p_version: await versionOf(ceo, "estimates", estimateId), p_decision: "approve", p_reason: "" });
  await rpc(ceo, "activate_project", { p_id: projectId, p_version: await versionOf(ceo, "projects", projectId), p_site_engineer_id: siteId });

  const { data: items } = await site.from("estimate_items").select("id, description").eq("estimate_id", estimateId);
  const itemId = (label) => items.find((row) => row.description === label).id;
  const cost = Math.round(materialQty * MATERIAL[2]) + Math.round(laborQty * LABOR[2]);
  const target = (cost * spent) / 100;

  // Materials: two delivered orders, each with a PO three days before delivery.
  const qty = Math.max(2, Math.round((target * MATERIAL_SHARE) / MATERIAL[2]));
  const requestId = await rpc(site, "create_purchase_request", {
    p_project_id: projectId, p_estimate_item_id: itemId(MATERIAL[0]), p_item_name: "", p_unit: "", p_quantity: qty,
    p_needed_by: manilaDate(5), p_priority: "medium", p_purchaser_id: buyerId, p_notes: "", p_above_reason: "",
  });
  await rpc(ceo, "review_purchase_request", { p_id: requestId, p_version: await versionOf(ceo, "purchase_requests", requestId), p_decision: "approve", p_reason: "" });
  const first = Math.ceil(qty / 2);
  for (const [batch, [quantity, daysAgo]] of [[first, Math.max(2, Math.round(age * 0.7))], [qty - first, Math.max(1, Math.round(age * 0.2))]].entries()) {
    const orderId = await rpc(purchaser, "create_purchase_order", {
      p_request_id: requestId, p_quantity: quantity, p_supplier_name: MATERIAL[3], p_quotation_ref: `PF-${index + 1}${batch ? "B" : "A"}`, p_unit_price: MATERIAL[2], p_notes: "",
    });
    const v = () => versionOf(purchaser, "purchase_orders", orderId);
    const { data: created } = await purchaser.from("purchase_orders").select("status").eq("id", orderId).single();
    if (created.status === "price_pending") await rpc(ceo, "review_purchase_order", { p_id: orderId, p_version: await v(), p_decision: "approve", p_reason: "" });
    const poDay = daysAgo + 3;
    const poPath = `${projectId}/${orderId}/demo-po.pdf`;
    await upload("purchase-receipts", poPath);
    const poNo = `PF-PO-${String(index + 1).padStart(2, "0")}${batch ? "B" : "A"}`;
    await rpc(purchaser, "upload_order_po", {
      p_id: orderId, p_version: await v(), p_po_number: poNo, p_po_date: manilaDate(-poDay),
      p_payment_terms: "credit", p_credit_days: 30, p_downpayment: null, p_balance_due_date: manilaDate(-poDay + 30),
      p_file_path: poPath, p_file_name: `${poNo}.pdf`, p_mime_type: "application/pdf", p_replace_reason: "",
    });
    await rpc(site, "record_delivery", {
      p_order_id: orderId, p_order_version: await v(), p_delivery_date: manilaDate(-daysAgo), p_quantity: quantity, p_condition: "good", p_notes: "",
    });
  }

  // Labor: one approved payroll expense for the rest of what is spent.
  const laborAmount = Math.max(1000, Math.round(target - qty * MATERIAL[2]));
  const expenseId = randomUUID();
  const proofPath = `${projectId}/${expenseId}/demo-proof.pdf`;
  await upload("expense-proofs", proofPath);
  const end = Math.max(1, Math.round(age * 0.1));
  await rpc(accounting, "save_expense", {
    p_id: expenseId, p_version: null, p_project_id: projectId, p_category: "labor",
    p_period_start: manilaDate(-(end + 6)), p_period_end: manilaDate(-end), p_amount: laborAmount, p_expense_date: manilaDate(-end),
    p_payee: "", p_reference_no: `PF-PAY-${index + 1}`, p_description: "", p_notes: "", p_worker_count: Math.max(3, Math.round(laborAmount / 5000)),
    p_allocations: [{ estimate_item_id: itemId(LABOR[0]), amount: laborAmount }],
    p_proof_path: proofPath, p_proof_file_name: "Payroll summary.pdf", p_proof_mime_type: "application/pdf",
  });
  await rpc(ceo, "review_expense", { p_id: expenseId, p_version: await versionOf(ceo, "expenses", expenseId), p_decision: "approve", p_reason: "" });

  if (done !== null) {
    await rpc(site, "create_progress_update", {
      p_project_id: projectId, p_progress_date: manilaDate(-1), p_overall_percent: done,
      p_summary: `Work at ${done}%.`, p_remarks: null,
    });
  }
  console.log(`  ${name}: ${done ?? "no update"}% done, about ${spent}% spent`);
}

async function seed() {
  const { data: profiles, error } = await admin.from("profiles").select("id, username").in("username", ["engineer", "site_engineer", "site_engineer2"]);
  if (error) throw new Error(`profiles: ${error.message}`);
  const ids = Object.fromEntries((profiles ?? []).map((row) => [row.username, row.id]));
  for (const name of ["engineer", "site_engineer", "site_engineer2"]) if (!ids[name]) throw new Error(`Account "${name}" not found. Run npm run seed:demo first.`);
  const purchaser = await signIn("purchaser");
  const clients = {
    ceo: await signIn("ceo"), estimator: await signIn("engineer"), site1: await signIn("site_engineer"), site2: await signIn("site_engineer2"),
    purchaser, accounting: await signIn("accounting"), buyerId: (await purchaser.auth.getUser()).data.user.id,
  };
  const { data: existing } = await clients.ceo.from("projects").select("name").eq("description", MARK);
  const have = new Set((existing ?? []).map((row) => row.name));
  for (const [index, project] of PROJECTS.entries()) {
    if (have.has(project[0])) { console.log(`  ${project[0]} exists, skipped`); continue; }
    await seedOne(clients, ids, project, index);
  }
  console.log(`Done. Open the CEO dashboard to see ${PROJECTS.length} more projects in the charts.`);
}

if (RESET || CLEAR) await clearProjects();
if (!CLEAR) await seed();
process.exit(0);
