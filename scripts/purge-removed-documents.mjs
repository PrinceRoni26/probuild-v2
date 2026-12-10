// Deletes from Storage the files of project documents that were already removed in the app
// (before D-140, removing a document only hid it and kept its file).
//
//   npm run documents:purge-removed            lists what would be deleted
//   npm run documents:purge-removed -- --yes   deletes those files
//
// The document rows stay (they are the history of what was uploaded and removed).
// Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from .env.local.

import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local.");
  process.exit(1);
}
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

const { data, error } = await admin.from("project_documents").select("storage_path, file_name").not("removed_at", "is", null);
if (error) throw new Error(`project_documents: ${error.message}`);
const paths = (data ?? []).map((row) => row.storage_path).filter(Boolean);
console.log(`${paths.length} removed document file(s) in Storage.`);
for (const row of data ?? []) console.log(`  ${row.file_name}`);
if (!process.argv.includes("--yes")) {
  if (paths.length) console.log("Run again with -- --yes to delete them.");
  process.exit(0);
}
for (let i = 0; i < paths.length; i += 100) {
  const { error: removeError } = await admin.storage.from("project-documents").remove(paths.slice(i, i + 100));
  if (removeError) throw new Error(`remove: ${removeError.message}`);
}
console.log(`Deleted ${paths.length} file(s) from Storage.`);
process.exit(0);
