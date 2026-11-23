import { requireRole } from "@/lib/auth/session";
import { ComingLater } from "@/features/placeholder/components/ComingLater";

export default async function Page() {
  await requireRole("payroll_manager");
  return <ComingLater title="Payroll" module="Payroll and attendance" />;
}
