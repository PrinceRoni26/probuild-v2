import { requireRole } from "@/lib/auth/session";
import { ComingLater } from "@/features/placeholder/components/ComingLater";

export default async function Page() {
  await requireRole("employee");
  return <ComingLater title="Home" module="Overtime requests" />;
}
