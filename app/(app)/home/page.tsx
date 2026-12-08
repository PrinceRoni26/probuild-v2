import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";

/** The employee's old placeholder home: overtime is their page now (D-092). */
export default async function Page() {
  await requireRole("employee");
  redirect("/overtime");
}
