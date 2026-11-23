// Demo seed: one account per role, plus sample projects at every workflow stage.
//
//   npm run seed:demo              create accounts and demo projects (skips existing)
//   npm run seed:demo -- --reset   delete ONLY the demo projects listed below, then rebuild them
//   npm run seed:demo -- --names   only update existing demo accounts' display names to the list below
//
// Reads NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
// SUPABASE_SERVICE_ROLE_KEY and DEMO_SEED_PASSWORD from .env.local.
// The service role is used ONLY for admin tooling: creating auth accounts,
// uploading demo files, and --reset of demo projects. All business data is
// created through the real RPCs, signed in as each demo user, so the seed
// exercises the same role and workflow checks as the app.

import { createClient } from "@supabase/supabase-js";
import ExcelJS from "exceljs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const password = process.env.DEMO_SEED_PASSWORD;
if (!url || !anonKey || !serviceKey || !password) {
  console.error("Missing Supabase env vars or DEMO_SEED_PASSWORD in .env.local.");
  process.exit(1);
}
const RESET = process.argv.includes("--reset");
const NAMES_ONLY = process.argv.includes("--names");

const EMAIL_DOMAIN = "probuild.local";
const DEMO_PROJECTS = ["Dela Cruz Residence", "Mabini Warehouse", "Santos Townhouse"];
const USERS = [
  { key: "admin", username: "demo_admin", full_name: "Patrick Stewart", role: "admin" },
  { key: "ceo", username: "demo_ceo", full_name: "Ruel Dumaguit", role: "ceo" },
  { key: "engineer", username: "demo_engineer", full_name: "KC Lim", role: "engineer" },
  { key: "engineer2", username: "demo_engineer2", full_name: "Julito Ochia", role: "engineer" },
  { key: "purchaser", username: "demo_purchaser", full_name: "Jessa Bactasa", role: "purchaser" },
  { key: "payroll", username: "demo_payroll", full_name: "Robbie Rivera", role: "payroll_manager" },
  { key: "gmea", username: "demo_gmea", full_name: "GMEA Office", role: "gmea" },
  { key: "employee", username: "demo_employee", full_name: "Jun Dela Rosa", role: "employee" },
];

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

// Accounts --------------------------------------------------------------------------

async function ensureUsers() {
  const existing = new Map();
  for (let page = 1; ; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    data.users.forEach((user) => existing.set(user.email, user));
    if (data.users.length < 200) break;
  }
  const ids = {};
  for (const user of USERS) {
    const email = `${user.username}@${EMAIL_DOMAIN}`;
    let authUser = existing.get(email);
    if (!authUser) {
      const { data, error } = await admin.auth.admin.createUser({
        email, password, email_confirm: true,
        user_metadata: { username: user.username, full_name: user.full_name, role: user.role, seed: "probuild-demo" },
      });
      if (error) throw new Error(`Creating ${user.username}: ${error.message}`);
      authUser = data.user;
      console.log(`created ${user.username} (${user.role})`);
    } else if (authUser.user_metadata?.full_name !== user.full_name) {
      // Keep existing demo accounts' display names in step with the list above.
      const { error } = await admin.auth.admin.updateUserById(authUser.id, {
        user_metadata: { ...authUser.user_metadata, full_name: user.full_name },
      });
      if (error) throw new Error(`Renaming ${user.username}: ${error.message}`);
    }
    const { error: profileError } = await admin.from("profiles").update({ full_name: user.full_name }).eq("id", authUser.id).neq("full_name", user.full_name);
    if (profileError) throw new Error(`Renaming ${user.username}: ${profileError.message}`);
    ids[user.key] = authUser.id;
  }
  return ids;
}

async function signIn(username) {
  const client = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await client.auth.signInWithPassword({ email: `${username}@${EMAIL_DOMAIN}`, password });
  if (error) throw new Error(`Sign-in ${username}: ${error.message}`);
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

// Reset (demo projects only) ------------------------------------------------------------

async function must(promise, label) {
  const { error } = await promise;
  if (error) throw new Error(`${label}: ${error.message}`);
}

async function resetDemoProjects() {
  const { data: projects } = await admin.from("projects").select("id, name").in("name", DEMO_PROJECTS);
  const ids = (projects ?? []).map((project) => project.id);
  if (ids.length === 0) return;
  console.log(`Resetting demo projects: ${projects.map((project) => project.name).join(", ")}`);
  const { data: estimates } = await admin.from("estimates").select("id").in("project_id", ids);
  const estimateIds = (estimates ?? []).map((estimate) => estimate.id);
  await must(admin.from("purchase_deliveries").delete().in("project_id", ids), "deliveries");
  await must(admin.from("purchase_orders").delete().in("project_id", ids), "orders");
  await must(admin.from("purchase_requests").delete().in("project_id", ids), "requests");
  await must(admin.from("progress_updates").delete().in("project_id", ids), "progress");
  await must(admin.from("project_documents").delete().in("project_id", ids), "documents");
  await must(admin.from("projects").update({ approved_estimate_id: null }).in("id", ids), "unlink estimate");
  if (estimateIds.length) {
    await must(admin.from("estimate_files").delete().in("estimate_id", estimateIds), "estimate files");
    await must(admin.from("estimates").delete().in("id", estimateIds), "estimates");
  }
  await must(admin.from("audit_logs").delete().in("project_id", ids), "audit");
  await must(admin.from("projects").delete().in("id", ids), "projects");
  for (const bucket of ["project-documents", "purchase-receipts", "estimate-files"]) {
    for (const projectId of ids) {
      const { data: files } = await admin.storage.from(bucket).list(projectId, { limit: 1000 });
      for (const entry of files ?? []) {
        const { data: inner } = await admin.storage.from(bucket).list(`${projectId}/${entry.name}`, { limit: 1000 });
        const paths = inner?.length ? inner.map((file) => `${projectId}/${entry.name}/${file.name}`) : [`${projectId}/${entry.name}`];
        await admin.storage.from(bucket).remove(paths);
      }
    }
  }
}

// Files --------------------------------------------------------------------------------

const DEMO_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n" +
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 144]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);
const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

async function uploadFile(bucket, path, bytes, contentType) {
  const { error } = await admin.storage.from(bucket).upload(path, bytes, { contentType, upsert: true });
  if (error) throw new Error(`upload ${path}: ${error.message}`);
}

/** A simple BOQ workbook like the estimators' sheets, ending in a GRAND TOTAL row. */
async function buildWorkbook(projectName, boq) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("BOQ");
  sheet.addRow(["PRODISENYO BUILDERS CORPORATION"]);
  sheet.addRow([]);
  sheet.addRow(["PROJECT", projectName]);
  sheet.addRow([]);
  sheet.addRow(["ITEM #", "DESCRIPTION", "QTY.", "UNIT", "UNIT COST", "TOTAL AMOUNT"]);
  let grand = 0;
  for (const item of boq) {
    const total = item.lines.reduce((sum, line) => sum + Math.round(line.quantity * line.unit_cost * 100), 0) / 100;
    grand += total;
    sheet.addRow([item.item_no, item.scope, item.quantity, item.unit, Math.round((total / item.quantity) * 100) / 100, total]);
  }
  sheet.addRow([]);
  sheet.addRow(["GRAND TOTAL (VAT EXCLUSIVE)", null, null, null, null, Math.round(grand * 100) / 100]);
  return { bytes: Buffer.from(await workbook.xlsx.writeBuffer()), total: Math.round(grand * 100) / 100 };
}

// Catalog & estimates --------------------------------------------------------------------

const CATALOG = [
  ["Portland cement (40 kg)", "materials", "bag", 265],
  ["Deformed bar 12mm x 6m", "materials", "pc", 385],
  ["Washed sand", "materials", "cu.m", 1450],
  ["Gravel 3/4", "materials", "cu.m", 1650],
  ["Marine plywood 3/4", "materials", "sheet", 1280],
  ["CHB 6 inch", "materials", "pc", 18.5],
  ["Floor tile 60x60", "materials", "sqm", 720],
  ["Tile adhesive (25 kg)", "materials", "bag", 390],
  ["Mason (daily)", "labor", "day", 850],
  ["Helper (daily)", "labor", "day", 600],
  ["Backhoe rental", "equipment", "day", 9500],
  ["Building permit", "permits", "lot", 25000],
];

async function seedCatalog(engineer) {
  const { data } = await engineer.from("cost_catalog_items").select("id, name");
  const byName = new Map((data ?? []).map((row) => [row.name, row.id]));
  for (const [name, category, unit, cost] of CATALOG) {
    if (byName.has(name)) continue;
    const id = await rpc(engineer, "save_catalog_item", {
      p_id: null, p_version: null, p_name: name, p_category: category, p_unit: unit, p_unit_cost: cost, p_is_active: true,
    });
    byName.set(name, id);
  }
  return byName;
}

function line(catalog, name, quantity) {
  const [, category, unit, cost] = CATALOG.find(([entry]) => entry === name);
  return { description: name, category, unit, quantity, unit_cost: cost, catalog_item_id: catalog.get(name) ?? null };
}

function subcon(description, subcontractor, quoteRef, amount) {
  return { description, category: "subcontract", unit: "lot", quantity: 1, unit_cost: amount, subcontractor_name: subcontractor, quote_ref: quoteRef };
}

async function createProject(ceo, project) {
  return rpc(ceo, "create_project", {
    p_name: project.name, p_location: project.location, p_client_name: project.client, p_description: "Demo project.",
    p_budget_ceiling: project.budget, p_start_date: manilaDate(project.startOffset), p_end_date: manilaDate(project.endOffset),
    p_estimate_engineer_id: project.estimateEngineer, p_vat_mode: "exclusive", p_vat_rate: 12,
  });
}

/** Saves the BOQ, uploads the matching workbook, and optionally submits. */
async function prepareEstimate(engineer, projectId, projectName, boq, { submit }) {
  const estimateId = await rpc(engineer, "save_estimate", {
    p_project_id: projectId, p_estimate_id: null, p_version: null, p_notes: "Prepared for the demo.", p_boq: boq,
  });
  const workbook = await buildWorkbook(projectName, boq);
  const path = `${projectId}/${estimateId}/demo-boq.xlsx`;
  await uploadFile("estimate-files", path, workbook.bytes, XLSX_TYPE);
  await rpc(engineer, "record_estimate_file", {
    p_estimate_id: estimateId, p_kind: "workbook", p_file_name: `${projectName} BOQ.xlsx`, p_storage_path: path,
    p_mime_type: XLSX_TYPE, p_file_size: workbook.bytes.length, p_detected_total: workbook.total,
    p_total_label: "GRAND TOTAL (VAT EXCLUSIVE) (BOQ, row " + (boq.length + 7) + ")",
  });
  if (submit) await rpc(engineer, "submit_estimate", { p_id: estimateId, p_version: await versionOf(engineer, "estimates", estimateId) });
  return estimateId;
}

// Purchasing -------------------------------------------------------------------------------

async function request(clients, ids, projectId, spec) {
  const { ceo, engineer } = clients;
  const id = await rpc(engineer, "create_purchase_request", {
    p_project_id: projectId, p_estimate_item_id: spec.itemId ?? null, p_item_name: spec.name ?? "", p_unit: spec.unit ?? "",
    p_quantity: spec.quantity, p_needed_by: manilaDate(spec.neededIn), p_priority: spec.priority ?? "medium",
    p_purchaser_id: ids.purchaser, p_notes: spec.notes ?? "", p_above_reason: spec.aboveReason ?? "",
  });
  if (spec.approve) {
    await rpc(ceo, "review_purchase_request", { p_id: id, p_version: await versionOf(ceo, "purchase_requests", id), p_decision: "approve", p_reason: "" });
  }
  return id;
}

/** Places an order and moves it to `stage`: price_pending | ready_to_pay | paid | received. */
async function order(clients, projectId, requestId, spec, stage) {
  const { ceo, engineer, purchaser } = clients;
  const id = await rpc(purchaser, "create_purchase_order", {
    p_request_id: requestId, p_quantity: spec.quantity, p_supplier_name: spec.supplier,
    p_quotation_ref: spec.quote, p_unit_price: spec.price, p_notes: spec.notes ?? "",
  });
  const v = () => versionOf(purchaser, "purchase_orders", id);
  const { data: created } = await purchaser.from("purchase_orders").select("status").eq("id", id).single();
  if (stage === "price_pending") return id;
  if (created.status === "price_pending") {
    await rpc(ceo, "review_purchase_order", { p_id: id, p_version: await v(), p_decision: "approve", p_reason: "" });
  }
  if (stage === "ready_to_pay") return id;
  const path = `${projectId}/${id}/demo-receipt.pdf`;
  await uploadFile("purchase-receipts", path, DEMO_PDF, "application/pdf");
  await rpc(purchaser, "record_order_payment", {
    p_id: id, p_version: await v(), p_payment_ref: `OR-${spec.quote}`, p_receipt_path: path,
    p_receipt_file_name: "official-receipt.pdf", p_receipt_mime_type: "application/pdf",
  });
  for (const drop of spec.deliveries ?? []) {
    await rpc(engineer, "record_delivery", {
      p_order_id: id, p_order_version: await v(), p_delivery_date: manilaDate(drop.daysAgo ? -drop.daysAgo : 0),
      p_quantity: drop.quantity, p_condition: drop.condition ?? "good", p_notes: drop.notes ?? "",
    });
  }
  return id;
}

// Projects ------------------------------------------------------------------------------------

async function seedProjects(ids) {
  const ceo = await signIn("demo_ceo");
  const engineer = await signIn("demo_engineer");
  const engineer2 = await signIn("demo_engineer2");
  const purchaser = await signIn("demo_purchaser");

  const { data: existing } = await ceo.from("projects").select("id").in("name", DEMO_PROJECTS);
  if (existing?.length) {
    console.log("Demo projects already exist. Use --reset to rebuild them.");
    return;
  }
  const catalog = await seedCatalog(engineer);
  const clients = { ceo, engineer, purchaser };

  // A: active project with purchases at every stage. -------------------------------------
  const a = await createProject(ceo, {
    name: "Dela Cruz Residence", location: "Brgy. San Isidro, Antipolo City", client: "Ramon Dela Cruz",
    budget: 4500000, startOffset: -45, endOffset: 180, estimateEngineer: ids.engineer,
  });
  const aBoq = [
    { item_no: "I", scope: "Concrete works (footings, columns, slab)", quantity: 85, unit: "cu.m", lines: [
      line(catalog, "Portland cement (40 kg)", 600), line(catalog, "Deformed bar 12mm x 6m", 450),
      line(catalog, "Washed sand", 40), line(catalog, "Gravel 3/4", 45), line(catalog, "Marine plywood 3/4", 120),
      line(catalog, "Mason (daily)", 160), line(catalog, "Helper (daily)", 240),
    ] },
    { item_no: "II", scope: "Masonry works", quantity: 260, unit: "sqm", lines: [
      line(catalog, "CHB 6 inch", 4000), line(catalog, "Portland cement (40 kg)", 180), line(catalog, "Mason (daily)", 80),
    ] },
    { item_no: "III", scope: "Tile works (floor)", quantity: 140, unit: "sqm", lines: [
      line(catalog, "Floor tile 60x60", 150), line(catalog, "Tile adhesive (25 kg)", 60), line(catalog, "Helper (daily)", 40),
    ] },
    { item_no: "IV", scope: "Electrical works", quantity: 1, unit: "lot", lines: [
      subcon("Electrical roughing-in and fixtures", "Volt Masters Electrical", "VM-2611-014", 385000),
    ] },
    { item_no: "V", scope: "Permits and fees", quantity: 1, unit: "lot", lines: [line(catalog, "Building permit", 1)] },
  ];
  const aEstimate = await prepareEstimate(engineer, a, "Dela Cruz Residence", aBoq, { submit: true });
  await rpc(ceo, "review_estimate", { p_id: aEstimate, p_version: await versionOf(ceo, "estimates", aEstimate), p_decision: "approve", p_reason: "" });
  await rpc(ceo, "activate_project", { p_id: a, p_version: await versionOf(ceo, "projects", a), p_site_engineer_id: ids.engineer });

  const { data: aItems } = await engineer.from("estimate_items").select("id, description").eq("estimate_id", aEstimate);
  const item = (name) => aItems.find((row) => row.description === name).id;

  // Cement: 200 bags approved; 160 bought now (two drops), 40 still open on the request.
  const cement = await request(clients, ids, a, { itemId: item("Portland cement (40 kg)"), quantity: 200, neededIn: 3, approve: true });
  await order(clients, a, cement, {
    quantity: 160, supplier: "Antipolo Hardware", quote: "AH-1102", price: 270,
    deliveries: [{ quantity: 100, daysAgo: 6 }, { quantity: 60, daysAgo: 2 }],
  }, "paid");
  // Plywood: fully bought and delivered -> request completed.
  const plywood = await request(clients, ids, a, { itemId: item("Marine plywood 3/4"), quantity: 60, neededIn: 4, approve: true });
  await order(clients, a, plywood, {
    quantity: 60, supplier: "Rizal Lumber", quote: "RL-5531", price: 1295,
    deliveries: [{ quantity: 60, daysAgo: 3, condition: "partly_damaged", notes: "3 sheets with chipped edges; supplier will replace." }],
  }, "paid");
  // Rebar: paid, nothing delivered yet.
  const rebar = await request(clients, ids, a, { itemId: item("Deformed bar 12mm x 6m"), quantity: 150, neededIn: 5, approve: true });
  await order(clients, a, rebar, { quantity: 150, supplier: "Steelmasters Inc.", quote: "SM-889", price: 379 }, "paid");
  // Gravel: first order paid; second order at a higher price waits for the CEO.
  const gravel = await request(clients, ids, a, { itemId: item("Gravel 3/4"), quantity: 30, neededIn: 7, priority: "high", approve: true });
  await order(clients, a, gravel, { quantity: 20, supplier: "Montalban Aggregates", quote: "MA-301", price: 1650, deliveries: [{ quantity: 20, daysAgo: 1 }] }, "paid");
  await order(clients, a, gravel, { quantity: 10, supplier: "Montalban Aggregates", quote: "MA-322", price: 1720, notes: "Supplier raised prices this week." }, "price_pending");
  // Sand: approved, no order yet (needs a quote).
  await request(clients, ids, a, { itemId: item("Washed sand"), quantity: 15, neededIn: 7, approve: true });
  // Tiles: approved, ready to pay (first price approved by the CEO).
  const tiles = await request(clients, ids, a, { itemId: item("Floor tile 60x60"), quantity: 150, neededIn: 14, approve: true });
  await order(clients, a, tiles, { quantity: 150, supplier: "Tile Depot Marikina", quote: "TD-7740", price: 705 }, "ready_to_pay");
  // Above the estimate: more CHB than planned, waiting for the CEO.
  await request(clients, ids, a, {
    itemId: item("CHB 6 inch"), quantity: 4300, neededIn: 10,
    aboveReason: "Added partition wall at the service area per owner's request.",
  });
  // Unplanned item waiting for the CEO.
  await request(clients, ids, a, {
    name: "Safety net (roll)", unit: "roll", quantity: 4, neededIn: 10, priority: "urgent",
    notes: "Required by the safety officer for the 2nd floor slab.",
  });

  await rpc(engineer, "create_progress_update", {
    p_project_id: a, p_progress_date: manilaDate(-14), p_overall_percent: 12,
    p_summary: "Site clearing, layout, and excavation for footings completed.", p_remarks: null,
  });
  await rpc(engineer, "create_progress_update", {
    p_project_id: a, p_progress_date: manilaDate(-2), p_overall_percent: 24,
    p_summary: "Footings and column starters poured. Ground floor slab formworks ongoing.", p_remarks: "Rain delayed pouring by one day.",
  });
  const docPath = `${a}/demo-floor-plan.pdf`;
  await uploadFile("project-documents", docPath, DEMO_PDF, "application/pdf");
  await rpc(ceo, "record_project_document", {
    p_project_id: a, p_category: "plans", p_file_name: "Floor plan (demo).pdf", p_storage_path: docPath,
    p_mime_type: "application/pdf", p_file_size: DEMO_PDF.length,
  });

  // B: planning, estimate submitted and waiting for the CEO. ------------------------------
  const b = await createProject(ceo, {
    name: "Mabini Warehouse", location: "Mabini St., Batangas City", client: "Mabini Trading Corp.",
    budget: 2800000, startOffset: 20, endOffset: 160, estimateEngineer: ids.engineer2,
  });
  await prepareEstimate(engineer2, b, "Mabini Warehouse", [
    { item_no: "I", scope: "Site works and excavation", quantity: 1, unit: "lot", lines: [line(catalog, "Backhoe rental", 6)] },
    { item_no: "II", scope: "Concrete works", quantity: 120, unit: "cu.m", lines: [
      line(catalog, "Portland cement (40 kg)", 900), line(catalog, "Deformed bar 12mm x 6m", 700),
      line(catalog, "Gravel 3/4", 60), line(catalog, "Mason (daily)", 300),
    ] },
    { item_no: "III", scope: "Roofing works", quantity: 1, unit: "lot", lines: [
      subcon("Pre-painted long-span roofing, supply and install", "Batangas Roofing Co.", "BRC-26-118", 640000),
    ] },
  ], { submit: true });

  // C: planning, draft estimate in progress (no workbook yet). -----------------------------
  const c = await createProject(ceo, {
    name: "Santos Townhouse", location: "Marikina Heights, Marikina City", client: "Santos Family",
    budget: 3200000, startOffset: 40, endOffset: 220, estimateEngineer: ids.engineer,
  });
  await rpc(engineer, "save_estimate", {
    p_project_id: c, p_estimate_id: null, p_version: null, p_notes: "", p_boq: [
      { item_no: "I", scope: "Masonry works", quantity: 180, unit: "sqm", lines: [line(catalog, "CHB 6 inch", 3000), line(catalog, "Portland cement (40 kg)", 350)] },
    ],
  });

  console.log("Seeded: Dela Cruz Residence (active), Mabini Warehouse (estimate awaiting CEO), Santos Townhouse (draft).");
}

const ids = await ensureUsers();
if (NAMES_ONLY) {
  console.log("Demo account names updated.");
  process.exit(0);
}
if (RESET) await resetDemoProjects();
await seedProjects(ids);
console.log("Done.");
process.exit(0);
