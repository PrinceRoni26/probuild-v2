import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";

// Kept so old links to /gmea still work; the GMEA workspace starts at /gmea-dashboard (D-043).
export default async function Page() {
  await requireRole("gmea", "ceo");
  redirect("/gmea-dashboard");
}
