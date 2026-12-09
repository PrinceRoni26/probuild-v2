// Fresh demo: clear ALL business data, keep the accounts, then load every demo seed.
//
//   npm run seed:fresh              asks you to type the Supabase project ref before deleting
//   npm run seed:fresh -- --yes     no prompt
//
// Steps (each is also its own npm script):
//   1. clear-data.mjs            delete all business data and files (keeps accounts, cost catalog, GMEA)
//   2. seed-demo.mjs             demo projects at every workflow stage, overhead, BOM planning projects
//   3. seed-progress-demo.mjs    Garcia Residence: 12 weeks of orders, labor and progress (progress chart)
//   4. seed-portfolio-demo.mjs   14 active projects in mixed states (CEO dashboard charts)
//   5. seed-vack.mjs             the VACK 4-storey quotation as a real estimate
//   6. seed-overtime-demo.mjs    overtime requests: approved, returned and waiting
// The 24 extra "bulk" projects (seed-bulk.mjs) are not loaded; add them with
// `node --env-file=.env.local scripts/seed-bulk.mjs` when you need volume.

import { spawnSync } from "node:child_process";

const yes = process.argv.includes("--yes");
const steps = [
  ["Clearing business data", "clear-data.mjs", yes ? ["--yes"] : []],
  ["Demo projects", "seed-demo.mjs", []],
  ["Progress demo (Garcia Residence)", "seed-progress-demo.mjs", []],
  ["Portfolio (14 active projects)", "seed-portfolio-demo.mjs", []],
  ["VACK quotation", "seed-vack.mjs", []],
  ["Overtime requests", "seed-overtime-demo.mjs", []],
];

for (const [index, [label, script, args]] of steps.entries()) {
  console.log(`\n=== ${index + 1}/${steps.length} ${label} ===`);
  const result = spawnSync(process.execPath, ["--env-file=.env.local", `scripts/${script}`, ...args], { stdio: "inherit" });
  if (result.status !== 0) {
    console.error(`\nStopped at step ${index + 1} (${script}).${index === 0 ? "" : " Fix the error, then run `npm run seed:fresh` again."}`);
    process.exit(result.status ?? 1);
  }
}
console.log("\nFresh demo data is ready. Sign in with any demo account.");
