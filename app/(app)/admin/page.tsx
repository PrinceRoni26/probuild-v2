import { requireRole } from "@/lib/auth/session";
import { ComingLater } from "@/features/placeholder/components/ComingLater";

export default async function Page() {
  await requireRole("admin");
  return <ComingLater title="User management" module="User management" />;
}
