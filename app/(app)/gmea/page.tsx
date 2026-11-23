import { requireRole } from "@/lib/auth/session";
import { ComingLater } from "@/features/placeholder/components/ComingLater";

export default async function Page() {
  await requireRole("gmea");
  return <ComingLater title="GMEA" module="The GMEA workspace" />;
}
