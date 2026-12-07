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

import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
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
const DEMO_PROJECTS = ["Dela Cruz Residence", "Bautista Commercial Building", "Mabini Warehouse", "Santos Townhouse"];
// Real Prodisenyo BOMs (materials only), loaded as planning projects with a draft estimate.
const DEMO_DATA_DIR = new URL("./demo-data/", import.meta.url);
const BOM_PROJECTS = JSON.parse(await readFile(new URL("bom-projects.json", DEMO_DATA_DIR), "utf8"));
const USERS = [
  { key: "admin", username: "demo_admin", full_name: "Patrick Stewart", role: "admin" },
  { key: "ceo", username: "demo_ceo", full_name: "Ruel Dumaguit", role: "ceo" },
  // D-054: estimators build estimates; site engineers request items and record deliveries.
  { key: "engineer", username: "demo_engineer", full_name: "KC Lim", role: "estimator" },
  { key: "engineer2", username: "demo_engineer2", full_name: "Julito Ochia", role: "estimator" },
  { key: "siteEngineer", username: "demo_site_engineer", full_name: "Junriel Rebalde", role: "site_engineer" },
  { key: "siteEngineer2", username: "demo_site_engineer2", full_name: "Jonathan Ouano", role: "site_engineer" },
  { key: "purchaser", username: "demo_purchaser", full_name: "Jessa Bactasa", role: "purchaser" },
  { key: "payroll", username: "demo_payroll", full_name: "Robbie Rivera", role: "payroll_manager" },
  { key: "gmea", username: "demo_gmea", full_name: "GMEA Office", role: "gmea" },
  { key: "employee", username: "demo_employee", full_name: "Jun Dela Rosa", role: "employee" },
  { key: "accounting", username: "demo_accounting", full_name: "Liza Mercado", role: "accounting" },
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
    // Keeps names and roles in step with the list above (e.g. engineers split in D-054).
    const { error: profileError } = await admin.from("profiles").update({ full_name: user.full_name, role: user.role }).eq("id", authUser.id);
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

/** Company overhead entered by the demo Accounting account (no project, so not covered below). */
async function resetDemoOverhead(accountingId) {
  const { data: rows } = await admin.from("expenses").select("id").is("project_id", null).eq("created_by", accountingId);
  const expenseIds = (rows ?? []).map((row) => row.id);
  if (expenseIds.length === 0) return;
  console.log(`Resetting ${expenseIds.length} demo overhead entries`);
  await must(admin.from("expenses").delete().in("id", expenseIds), "demo overhead");
  for (const id of expenseIds) {
    const { data: files } = await admin.storage.from("expense-proofs").list(`overhead/${id}`, { limit: 100 });
    if (files?.length) await admin.storage.from("expense-proofs").remove(files.map((file) => `overhead/${id}/${file.name}`));
  }
}

async function resetDemoProjects() {
  const { data: projects } = await admin.from("projects").select("id, name").in("name", [...DEMO_PROJECTS, ...BOM_PROJECTS.map((project) => project.name)]);
  const ids = (projects ?? []).map((project) => project.id);
  if (ids.length === 0) return;
  console.log(`Resetting demo projects: ${projects.map((project) => project.name).join(", ")}`);
  // Rows that point at the projects and are not business records: notifications and the
  // public site feed.
  await must(admin.from("public_site_events").delete().in("project_id", ids), "public site events");
  await must(admin.from("notifications").delete().in("project_id", ids), "notifications");
  const { data: estimates } = await admin.from("estimates").select("id").in("project_id", ids);
  const estimateIds = (estimates ?? []).map((estimate) => estimate.id);
  const { data: expenses } = await admin.from("expenses").select("id").in("project_id", ids);
  const expenseIds = (expenses ?? []).map((expense) => expense.id);
  if (expenseIds.length) await must(admin.from("expense_allocations").delete().in("expense_id", expenseIds), "expense allocations");
  await must(admin.from("expenses").delete().in("project_id", ids), "expenses");
  await must(admin.from("purchase_payments").delete().in("project_id", ids), "payments");
  await must(admin.from("purchase_order_pos").delete().in("project_id", ids), "PO files");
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
  for (const bucket of ["project-documents", "purchase-receipts", "estimate-files", "expense-proofs"]) {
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
      p_work_type: category === "labor" ? "Labor" : category === "equipment" ? "Equipment" : "General", p_owner_supplied: false,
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
    p_quote: {},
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

/**
 * Places an order and moves it along (D-044, D-046):
 *   stage "price_pending" stops at the CEO; "approved" stops before the PO;
 *   spec.po uploads a PO; spec.payments records payments (or "paid" pays it all with no PO);
 *   spec.deliveries records drops (allowed once a PO or payment exists).
 */
async function order(clients, projectId, requestId, spec, stage) {
  const { ceo, engineer, purchaser } = clients;
  const id = await rpc(purchaser, "create_purchase_order", {
    p_request_id: requestId, p_quantity: spec.quantity, p_supplier_name: spec.supplier,
    p_quotation_ref: spec.quote, p_unit_price: spec.price, p_notes: spec.notes ?? "",
  });
  const v = () => versionOf(purchaser, "purchase_orders", id);
  const { data: created } = await purchaser.from("purchase_orders").select("status, total_price").eq("id", id).single();
  if (stage === "price_pending") return id;
  if (created.status === "price_pending") {
    await rpc(ceo, "review_purchase_order", { p_id: id, p_version: await v(), p_decision: "approve", p_reason: "" });
  }
  if (stage === "approved") return id;
  if (spec.po) {
    const path = `${projectId}/${id}/demo-po.pdf`;
    await uploadFile("purchase-receipts", path, DEMO_PDF, "application/pdf");
    const onCredit = spec.po.terms === "credit" || spec.po.terms === "downpayment_credit";
    await rpc(purchaser, "upload_order_po", {
      p_id: id, p_version: await v(), p_po_number: spec.po.number, p_po_date: manilaDate(-(spec.po.daysAgo ?? 7)),
      p_payment_terms: spec.po.terms, p_credit_days: spec.po.terms === "credit" ? spec.po.creditDays ?? 30 : null,
      p_downpayment: spec.po.terms === "downpayment_credit" ? spec.po.downpayment : null,
      p_balance_due_date: onCredit ? manilaDate(spec.po.dueIn ?? 14) : null,
      p_file_path: path, p_file_name: `${spec.po.number}.pdf`, p_mime_type: "application/pdf", p_replace_reason: "",
    });
  }
  const payments = spec.payments ?? (stage === "paid" ? [{ amount: Number(created.total_price), daysAgo: 7, method: "cash" }] : []);
  for (const [index, payment] of payments.entries()) {
    const path = `${projectId}/${id}/demo-receipt-${index + 1}.pdf`;
    await uploadFile("purchase-receipts", path, DEMO_PDF, "application/pdf");
    await rpc(payment.byAccounting ? clients.accounting : purchaser, "record_order_payment", {
      p_id: id, p_version: await v(), p_amount: payment.amount, p_paid_on: manilaDate(-(payment.daysAgo ?? 0)),
      p_method: payment.method ?? "check", p_or_number: `OR-${spec.quote}-${index + 1}`,
      p_receipt_path: path, p_receipt_file_name: `official-receipt-${index + 1}.pdf`, p_receipt_mime_type: "application/pdf",
      p_notes: payment.notes ?? "",
    });
  }
  for (const drop of spec.deliveries ?? []) {
    await rpc(engineer, "record_delivery", {
      p_order_id: id, p_order_version: await v(), p_delivery_date: manilaDate(drop.daysAgo ? -drop.daysAgo : 0),
      p_quantity: drop.quantity, p_condition: drop.condition ?? "good", p_notes: drop.notes ?? "",
    });
  }
  return id;
}

// Accounting expenses (D-045) --------------------------------------------------------------

async function expense(accounting, projectId, spec) {
  const id = randomUUID();
  const path = `${projectId ?? "overhead"}/${id}/demo-proof.pdf`;
  await uploadFile("expense-proofs", path, DEMO_PDF, "application/pdf");
  await rpc(accounting, "save_expense", {
    p_id: id, p_version: null, p_project_id: projectId, p_category: spec.category,
    p_period_start: spec.from === undefined ? null : manilaDate(spec.from), p_period_end: spec.to === undefined ? null : manilaDate(spec.to),
    p_amount: spec.amount, p_expense_date: manilaDate(-(spec.daysAgo ?? 1)), p_payee: spec.payee ?? "", p_reference_no: spec.ref ?? "",
    p_description: spec.description ?? "", p_notes: spec.notes ?? "", p_allocations: spec.allocations ?? [],
    p_proof_path: path, p_proof_file_name: spec.file ?? "proof.pdf", p_proof_mime_type: "application/pdf",
    p_worker_count: spec.workers ?? null,
  });
  return id;
}

async function reviewExpense(ceo, id, decision, reason = "") {
  await rpc(ceo, "review_expense", { p_id: id, p_version: await versionOf(ceo, "expenses", id), p_decision: decision, p_reason: reason });
}

// Projects ------------------------------------------------------------------------------------

async function seedProjects(ids) {
  const ceo = await signIn("demo_ceo");
  // Site engineers: Junriel Rebalde (Dela Cruz), Jonathan Ouano (Bautista). Estimators: KC Lim, Julito Ochia.
  // `engineer` / `siteEngineer` are the site engineers of Dela Cruz / Bautista.
  const engineer = await signIn("demo_site_engineer");
  const engineer2 = await signIn("demo_engineer2");
  const estimator = await signIn("demo_engineer");
  const siteEngineer = await signIn("demo_site_engineer2");
  const purchaser = await signIn("demo_purchaser");
  const accounting = await signIn("demo_accounting");

  const { data: existing } = await ceo.from("projects").select("id").in("name", DEMO_PROJECTS);
  if (existing?.length) {
    console.log("Demo projects already exist. Use --reset to rebuild them.");
    return;
  }
  const catalog = await seedCatalog(estimator);
  const clients = { ceo, engineer, purchaser, accounting };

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
  const aEstimate = await prepareEstimate(estimator, a, "Dela Cruz Residence", aBoq, { submit: true });
  await rpc(ceo, "review_estimate", { p_id: aEstimate, p_version: await versionOf(ceo, "estimates", aEstimate), p_decision: "approve", p_reason: "" });
  await rpc(ceo, "activate_project", { p_id: a, p_version: await versionOf(ceo, "projects", a), p_site_engineer_id: ids.siteEngineer });

  const { data: aItems } = await engineer.from("estimate_items").select("id, description, category, boq_item_id").eq("estimate_id", aEstimate);
  const item = (name) => aItems.find((row) => row.description === name).id;

  // Cement: 200 bags approved; 160 bought on a PO (downpayment, balance on credit), 120 delivered,
  // only the downpayment paid -> "owed for goods already delivered". 40 still open on the request.
  const cement = await request(clients, ids, a, { itemId: item("Portland cement (40 kg)"), quantity: 200, neededIn: 3, approve: true });
  await order(clients, a, cement, {
    quantity: 160, supplier: "Antipolo Hardware", quote: "AH-1102", price: 270,
    po: { number: "PO-2026-0311", terms: "downpayment_credit", downpayment: 21600, daysAgo: 8, dueIn: 13 },
    payments: [{ amount: 21600, daysAgo: 8, method: "check", notes: "Downpayment per PO" }],
    deliveries: [{ quantity: 70, daysAgo: 6 }, { quantity: 50, daysAgo: 2 }],
  }, "issued");
  // Plywood: cash with no PO, paid in full, delivered -> settled, request completed.
  const plywood = await request(clients, ids, a, { itemId: item("Marine plywood 3/4"), quantity: 60, neededIn: 4, approve: true });
  await order(clients, a, plywood, {
    quantity: 60, supplier: "Rizal Lumber", quote: "RL-5531", price: 1295,
    deliveries: [{ quantity: 60, daysAgo: 3, condition: "partly_damaged", notes: "3 sheets with chipped edges; supplier will replace." }],
  }, "paid");
  // Rebar: PO on credit (30 days), nothing delivered or paid yet.
  const rebar = await request(clients, ids, a, { itemId: item("Deformed bar 12mm x 6m"), quantity: 150, neededIn: 5, approve: true });
  await order(clients, a, rebar, {
    quantity: 150, supplier: "Steelmasters Inc.", quote: "SM-889", price: 379,
    po: { number: "SM-PO-4471", terms: "credit", creditDays: 30, daysAgo: 1, dueIn: 29 },
  }, "issued");
  // Gravel: first order paid before delivery (PO + Accounting paid it), delivered -> settled;
  // second order at a higher price waits for the CEO.
  const gravel = await request(clients, ids, a, { itemId: item("Gravel 3/4"), quantity: 30, neededIn: 7, priority: "high", approve: true });
  await order(clients, a, gravel, {
    quantity: 20, supplier: "Montalban Aggregates", quote: "MA-301", price: 1650,
    po: { number: "MA-PO-301", terms: "pay_before_delivery", daysAgo: 4 },
    payments: [{ amount: 33000, daysAgo: 4, method: "bank_transfer", byAccounting: true }],
    deliveries: [{ quantity: 20, daysAgo: 1 }],
  }, "issued");
  await order(clients, a, gravel, { quantity: 10, supplier: "Montalban Aggregates", quote: "MA-322", price: 1720, notes: "Supplier raised prices this week." }, "price_pending");
  // Sand: approved, no order yet (needs a quote).
  await request(clients, ids, a, { itemId: item("Washed sand"), quantity: 15, neededIn: 7, approve: true });
  // Tiles: price approved by the CEO; the purchaser uploads the PO next.
  const tiles = await request(clients, ids, a, { itemId: item("Floor tile 60x60"), quantity: 150, neededIn: 14, approve: true });
  await order(clients, a, tiles, { quantity: 150, supplier: "Tile Depot Marikina", quote: "TD-7740", price: 705 }, "approved");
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

  // Accounting on Dela Cruz (D-045, D-048). Weekly payroll: week -21..-15 split across two
  // labor lines (approved); week -14..-8 on one line, waiting for the CEO — labor runs ahead
  // of work done (24%), so the CEO card warns. Week -7..-1 is not entered yet -> Things to do.
  const labor = aItems.filter((row) => row.category === "labor");
  const week46 = await expense(accounting, a, {
    category: "labor", from: -21, to: -15, amount: 71900, workers: 12, daysAgo: 14, ref: "PR-2026-46", file: "Payroll summary week 46.pdf",
    allocations: [{ estimate_item_id: labor[0].id, amount: 44000 }, { estimate_item_id: labor[1].id, amount: 27900 }],
  });
  await reviewExpense(ceo, week46, "approve");
  await expense(accounting, a, {
    category: "labor", from: -14, to: -8, amount: 84500, workers: 14, daysAgo: 7, ref: "PR-2026-47", file: "Payroll summary week 47.pdf",
    notes: "Includes 6 hours overtime for the slab pour.", allocations: [{ estimate_item_id: labor[0].id, amount: 84500 }],
  });
  const sub = await expense(accounting, a, {
    category: "subcontractor", amount: 115500, daysAgo: 3, payee: "Volt Masters Electrical", ref: "VM-INV-0091",
    description: "Electrical mobilization (30%)", file: "Invoice VM-INV-0091.pdf",
    allocations: [{ estimate_item_id: item("Electrical roughing-in and fixtures") }],
  });
  await reviewExpense(ceo, sub, "return", "Attach the signed progress billing, not just the invoice.");
  const concreteScope = aItems.find((row) => row.description === "Portland cement (40 kg)").boq_item_id;
  await expense(accounting, a, {
    category: "equipment", amount: 19000, daysAgo: 2, payee: "Rizal Heavy Equipment", ref: "RHE-2231",
    description: "Backhoe, 2 days", file: "Invoice RHE-2231.pdf", allocations: [{ boq_item_id: concreteScope }],
  });
  const permitA = await expense(accounting, a, {
    category: "permits_misc", amount: 6500, daysAgo: 20, payee: "City of Antipolo", ref: "OR-5520193",
    description: "Building permit renewal", file: "Official receipt OR-5520193.pdf", allocations: [{ estimate_item_id: item("Building permit") }],
  });
  await reviewExpense(ceo, permitA, "approve");

  // D: second active project, set up to show every Accounting screen. ------------------------
  const engineer2Clients = { ...clients, engineer: siteEngineer };
  const d = await createProject(ceo, {
    name: "Bautista Commercial Building", location: "J.P. Rizal Ave., Cainta, Rizal", client: "Bautista Holdings Inc.",
    budget: 6200000, startOffset: -60, endOffset: 150, estimateEngineer: ids.engineer2,
  });
  const dBoq = [
    { item_no: "I", scope: "Site works and excavation", quantity: 1, unit: "lot", lines: [line(catalog, "Backhoe rental", 8)] },
    { item_no: "II", scope: "Concrete works", quantity: 140, unit: "cu.m", lines: [
      line(catalog, "Portland cement (40 kg)", 900), line(catalog, "Deformed bar 12mm x 6m", 700),
      line(catalog, "Marine plywood 3/4", 150), line(catalog, "Gravel 3/4", 60),
      line(catalog, "Mason (daily)", 300), line(catalog, "Helper (daily)", 420),
    ] },
    { item_no: "III", scope: "Masonry works", quantity: 320, unit: "sqm", lines: [line(catalog, "CHB 6 inch", 5000)] },
    { item_no: "IV", scope: "Painting", quantity: 1, unit: "lot", lines: [
      subcon("Painting, supply and labor", "J&R Painting Services", "JR-26-077", 150000),
    ] },
    { item_no: "V", scope: "Permits and fees", quantity: 1, unit: "lot", lines: [line(catalog, "Building permit", 1)] },
  ];
  const dEstimate = await prepareEstimate(engineer2, d, "Bautista Commercial Building", dBoq, { submit: true });
  await rpc(ceo, "review_estimate", { p_id: dEstimate, p_version: await versionOf(ceo, "estimates", dEstimate), p_decision: "approve", p_reason: "" });
  await rpc(ceo, "activate_project", { p_id: d, p_version: await versionOf(ceo, "projects", d), p_site_engineer_id: ids.siteEngineer2 });
  const { data: dItems } = await siteEngineer.from("estimate_items").select("id, description, category, boq_item_id").eq("estimate_id", dEstimate);
  const dItem = (name) => dItems.find((row) => row.description === name).id;

  // Unpaid POs on D: overdue, due in 4 days (all delivered), on delivery, partly paid with goods owed.
  const dPlywood = await request(engineer2Clients, ids, d, { itemId: dItem("Marine plywood 3/4"), quantity: 60, neededIn: 2, approve: true });
  await order(engineer2Clients, d, dPlywood, {
    quantity: 60, supplier: "Rizal Lumber", quote: "RL-5602", price: 1280,
    po: { number: "PO-305", terms: "pay_before_delivery", daysAgo: 9 },
  }, "issued");
  const dChb = await request(engineer2Clients, ids, d, { itemId: dItem("CHB 6 inch"), quantity: 3000, neededIn: 5, approve: true });
  await order(engineer2Clients, d, dChb, {
    quantity: 3000, supplier: "Cainta Hollowblocks", quote: "CH-322", price: 18.5,
    po: { number: "PO-322", terms: "credit", creditDays: 30, daysAgo: 26, dueIn: 4 },
    deliveries: [{ quantity: 1800, daysAgo: 20 }, { quantity: 1200, daysAgo: 12 }],
  }, "issued");
  const dCement = await request(engineer2Clients, ids, d, { itemId: dItem("Portland cement (40 kg)"), quantity: 120, neededIn: 3, approve: true });
  await order(engineer2Clients, d, dCement, {
    quantity: 120, supplier: "San Mateo Hardware", quote: "SMH-311", price: 265,
    po: { number: "PO-311", terms: "cash_on_delivery", daysAgo: 2 },
  }, "issued");
  const dRebar = await request(engineer2Clients, ids, d, { itemId: dItem("Deformed bar 12mm x 6m"), quantity: 100, neededIn: 2, approve: true });
  await order(engineer2Clients, d, dRebar, {
    quantity: 100, supplier: "Teresa Steel", quote: "TS-324", price: 385,
    po: { number: "PO-324", terms: "downpayment_credit", downpayment: 19250, daysAgo: 10, dueIn: 12 },
    payments: [{ amount: 19250, daysAgo: 10, method: "bank_transfer", byAccounting: true, notes: "50% downpayment" }],
    deliveries: [{ quantity: 60, daysAgo: 3 }],
  }, "issued");

  await rpc(siteEngineer, "create_progress_update", {
    p_project_id: d, p_progress_date: manilaDate(-20), p_overall_percent: 30,
    p_summary: "Excavation and footings done. Ground floor columns poured.", p_remarks: null,
  });
  await rpc(siteEngineer, "create_progress_update", {
    p_project_id: d, p_progress_date: manilaDate(-5), p_overall_percent: 41,
    p_summary: "Second floor slab formworks and CHB laying ongoing.", p_remarks: null,
  });

  // Accounting on D: two approved payroll weeks, then a returned one (worker count wrong) ->
  // "Labor not entered yet" points to the returned entry. Plus every status of expense.
  const dLabor = dItems.filter((row) => row.category === "labor");
  for (const week of [
    { from: -29, to: -23, amount: 62400, workers: 11, ref: "PR-D-44" },
    { from: -22, to: -16, amount: 68900, workers: 12, ref: "PR-D-45" },
  ]) {
    const id = await expense(accounting, d, {
      category: "labor", ...week, daysAgo: -week.to - 1, file: `Payroll summary ${week.ref}.pdf`,
      allocations: [{ estimate_item_id: dLabor[0].id, amount: week.amount }],
    });
    await reviewExpense(ceo, id, "approve");
  }
  const dWeek3 = await expense(accounting, d, {
    category: "labor", from: -15, to: -9, amount: 112400, workers: 18, daysAgo: 8, ref: "PR-D-46", file: "Payroll summary PR-D-46.pdf",
    allocations: [{ estimate_item_id: dLabor[0].id, amount: 112400 }],
  });
  await reviewExpense(ceo, dWeek3, "return", "Payroll summary shows 16 workers, you entered 18. Fix the count.");
  const backhoe = await expense(accounting, d, {
    category: "equipment", amount: 18000, daysAgo: 6, payee: "ABC Equipment Rentals", ref: "Q-1128",
    description: "Backhoe rental, 1 day", file: "Quotation Q-1128.pdf", allocations: [{ estimate_item_id: dItem("Backhoe rental") }],
  });
  await reviewExpense(ceo, backhoe, "return", "Attach the rental invoice, not the quotation.");
  const painting = await expense(accounting, d, {
    category: "subcontractor", amount: 45000, daysAgo: 14, payee: "J&R Painting Services", ref: "INV-0451",
    description: "Painting downpayment (30%)", file: "Invoice INV-0451.pdf", allocations: [{ estimate_item_id: dItem("Painting, supply and labor") }],
  });
  await reviewExpense(ceo, painting, "approve");
  const mixer = await expense(accounting, d, {
    category: "equipment", amount: 21400, daysAgo: 30, payee: "ABC Equipment Rentals", ref: "SI-09811",
    description: "Concrete mixer rental, 2 weeks", file: "Invoice SI-09811.pdf", allocations: [{ estimate_item_id: dItem("Backhoe rental") }],
  });
  await reviewExpense(ceo, mixer, "approve");
  const fuel = await expense(accounting, d, {
    category: "equipment", amount: 3200, daysAgo: 22, payee: "Petron Cainta", ref: "OR-118802",
    description: "Fuel for mixer", file: "Receipt OR-118802.pdf", allocations: [{ estimate_item_id: dItem("Backhoe rental") }],
  });
  await reviewExpense(ceo, fuel, "approve");
  await rpc(ceo, "void_expense", { p_id: fuel, p_version: await versionOf(ceo, "expenses", fuel), p_reason: "Duplicate entry — same receipt was entered twice." });
  await expense(accounting, d, {
    category: "permits_misc", amount: 2000, daysAgo: 1, payee: "Barangay San Isidro", ref: "BC-2026-1187",
    description: "Barangay clearance", file: "Official receipt BC-2026-1187.pdf", allocations: [{ estimate_item_id: dItem("Building permit") }],
  });

  // Company overhead for this month: approved, waiting, returned. -------------------------
  const { count: overheadCount } = await accounting.from("expenses").select("id", { count: "exact", head: true }).is("project_id", null);
  if (!overheadCount) {
    const approve = async (spec) => reviewExpense(ceo, await expense(accounting, null, spec), "approve");
    await approve({ category: "office_rent", amount: 45000, daysAgo: 3, payee: "Building owner", ref: "OR-88812",
      description: "Office rent, this month", file: "Official receipt OR-88812.pdf" });
    await approve({ category: "utilities", amount: 8450, daysAgo: 2, payee: "Electric company", ref: "MER-1125",
      description: "Electricity, last month's bill", file: "Bill and receipt MER-1125.pdf" });
    await approve({ category: "utilities", amount: 2999, daysAgo: 2, payee: "Internet provider", ref: "PLDT-7781",
      description: "Internet", file: "Receipt PLDT-7781.pdf" });
    await approve({ category: "utilities", amount: 1240, daysAgo: 2, payee: "Water utility", ref: "MW-5512",
      description: "Water, last month's bill", file: "Bill and receipt MW-5512.pdf" });
    await expense(accounting, null, { category: "admin_salaries", from: -18, to: -4, amount: 62000, daysAgo: 2, payee: "Office staff payroll",
      ref: "PR-OFC-22", description: "Admin salaries, 4 staff", file: "Payroll summary office.pdf" });
    const supplies = await expense(accounting, null, { category: "office_supplies", amount: 1860, daysAgo: 2, payee: "Office supply store",
      ref: "OS-4471", description: "Office supplies", file: "Receipt OS-4471.jpg" });
    await reviewExpense(ceo, supplies, "return", "Receipt unreadable — upload a clearer photo.");
  }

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
  await rpc(estimator, "save_estimate", {
    p_quote: {},
    p_project_id: c, p_estimate_id: null, p_version: null, p_notes: "", p_boq: [
      { item_no: "I", scope: "Masonry works", quantity: 180, unit: "sqm", lines: [line(catalog, "CHB 6 inch", 3000), line(catalog, "Portland cement (40 kg)", 350)] },
    ],
  });

  console.log("Seeded: Dela Cruz Residence and Bautista Commercial Building (active, with POs, payments and Accounting expenses),");
  console.log("        company overhead for this month, Mabini Warehouse (estimate awaiting CEO), Santos Townhouse (draft).");
}

// BOM projects (materials only) ----------------------------------------------------------------

/**
 * Each BOM in demo-data/ becomes a planning project with a draft estimate of its material lines,
 * prepared by Julito Ochia (the quantity surveyor on the BOMs), with the original workbook attached.
 * Left as a draft so the engineer can price the open lines before submitting.
 * Skips any that already exist, so it also runs on a database that was seeded before.
 */
async function seedBomProjects(ids) {
  const ceo = await signIn("demo_ceo");
  const engineer = await signIn("demo_engineer2");
  const { data: existing } = await ceo.from("projects").select("name").in("name", BOM_PROJECTS.map((project) => project.name));
  const have = new Set((existing ?? []).map((row) => row.name));
  for (const project of BOM_PROJECTS) {
    if (have.has(project.name)) continue;
    const projectId = await rpc(ceo, "create_project", {
      p_name: project.name, p_location: project.location, p_client_name: project.client,
      p_description: `From the Prodisenyo BOM dated ${project.bomDate}. Estimate holds the material lines only.`,
      p_budget_ceiling: project.budget, p_start_date: manilaDate(30), p_end_date: manilaDate(390),
      p_estimate_engineer_id: ids.engineer2, p_vat_mode: "exclusive", p_vat_rate: 12,
    });
    const estimateId = await rpc(engineer, "save_estimate", {
      p_quote: {},
      p_project_id: projectId, p_estimate_id: null, p_version: null,
      p_notes: "Materials only, from the BOM. Labor, equipment and indirect costs are not included.", p_boq: project.boq,
    });
    const bytes = await readFile(new URL(project.source, DEMO_DATA_DIR));
    const path = `${projectId}/${estimateId}/bom.xlsx`;
    await uploadFile("estimate-files", path, bytes, XLSX_TYPE);
    await rpc(engineer, "record_estimate_file", {
      p_estimate_id: estimateId, p_kind: "workbook", p_file_name: project.file, p_storage_path: path,
      p_mime_type: XLSX_TYPE, p_file_size: bytes.length, p_detected_total: project.budget,
      p_total_label: "GRAND TOTAL (VAT EXCLUSIVE) (BOQ)",
    });
    const lines = project.boq.reduce((sum, item) => sum + item.lines.length, 0);
    console.log(`Seeded ${project.name}: ${project.boq.length} BOQ items, ${lines} material lines (draft).`);
  }
}

const ids = await ensureUsers();
if (NAMES_ONLY) {
  console.log("Demo account names updated.");
  process.exit(0);
}
if (RESET) {
  await resetDemoProjects();
  await resetDemoOverhead(ids.accounting);
}
await seedProjects(ids);
await seedBomProjects(ids);
console.log("Done.");
process.exit(0);
