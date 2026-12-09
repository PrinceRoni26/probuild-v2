// Overtime demo seed: a few overtime requests in every state (approved, returned, waiting),
// filed by different staff on running projects, decided by the CEO.
//
//   npm run seed:overtime     (also part of `npm run seed:fresh`)
//
// Skips if any overtime request already exists. Every row goes through the real RPCs, signed in
// as each demo user. Reads NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and
// DEMO_SEED_PASSWORD from .env.local.

import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const password = process.env.DEMO_SEED_PASSWORD;
if (!url || !anonKey || !password) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY or DEMO_SEED_PASSWORD in .env.local.");
  process.exit(1);
}
const EMAIL_DOMAIN = "probuild.local";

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
async function versionOf(client, id) {
  const { data, error } = await client.from("overtime_requests").select("version").eq("id", id).single();
  if (error) throw new Error(`overtime version: ${error.message}`);
  return data.version;
}

// who, project (by name; null = office work), days ago, start, end, reason, decision, return reason
const REQUESTS = [
  ["site_engineer2", "Garcia Residence", 12, "17:00", "21:00", "Second floor slab pour ran late; stayed to finish curing cover.", "approve"],
  ["site_engineer", "Reyes Townhouse", 9, "17:00", "20:00", "Received late cement and rebar delivery and checked the count.", "approve"],
  ["purchaser", null, 7, "18:00", "21:00", "Canvassed tile suppliers and prepared three quotes for the CEO.", "approve"],
  ["employee", "Garcia Residence", 6, "17:00", "22:00", "Helped the masons finish CHB walls before the rain.", "approve"],
  ["accounting", null, 5, "17:30", "20:30", "Month-end payroll and supplier payment schedule.", "return", "Please split this into two days; part of it was on the 4th."],
  ["site_engineer", "Dela Cruz Bungalow", 3, "17:00", "19:30", "Re-checked formworks after the inspector's comments.", "approve"],
  ["employee", "Reyes Townhouse", 2, "17:00", "21:00", "Unloaded and stored the floor tile delivery.", null],
  ["site_engineer2", "Villanueva Duplex", 1, "17:00", "20:00", "Column rebar inspection with the structural engineer.", null],
  ["purchaser", null, 1, "18:00", "20:00", "Followed up late deliveries with two suppliers.", null],
];

const ceo = await signIn("ceo");
const { count } = await ceo.from("overtime_requests").select("id", { count: "exact", head: true });
if (count) {
  console.log("Overtime requests already exist. Skipped.");
  process.exit(0);
}
const { data: projects } = await ceo.from("projects").select("id, name").in("status", ["planning", "active", "on_hold"]);
const projectId = (name) => (name ? projects.find((project) => project.name === name)?.id ?? null : null);

const clients = {};
for (const [who, project, daysAgo, start, end, reason, decision, returnReason] of REQUESTS) {
  clients[who] ??= await signIn(who);
  const id = await rpc(clients[who], "save_overtime_request", {
    p_id: null, p_version: null, p_project_id: projectId(project), p_work_date: manilaDate(-daysAgo), p_start: start, p_end: end, p_reason: reason,
  });
  if (decision) {
    await rpc(ceo, "review_overtime_request", { p_id: id, p_version: await versionOf(ceo, id), p_decision: decision, p_reason: returnReason ?? "" });
  }
  console.log(`  Overtime: ${who}, ${start}–${end}, ${decision === "approve" ? "approved" : decision === "return" ? "returned" : "waiting for the CEO"}`);
}
console.log(`Seeded ${REQUESTS.length} overtime requests.`);
process.exit(0);
