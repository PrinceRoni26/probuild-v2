import { requireRole } from "@/lib/auth/session";
import { getOvertime } from "@/features/overtime/server/getOvertime";
import { OvertimePage } from "@/features/overtime/components/OvertimePage";
import { OVERTIME_FILERS, OVERTIME_VIEWERS } from "@/features/overtime/utils/overtime";

export const metadata = { title: "Overtime" };

export default async function Page() {
  const { userId, profile } = await requireRole("ceo", ...OVERTIME_FILERS);
  const { items, projects } = await getOvertime();
  return (
    <OvertimePage items={items} projects={projects} viewerId={userId}
      canFile={(OVERTIME_FILERS as readonly string[]).includes(profile.role)}
      isCeo={profile.role === "ceo"}
      seesAll={(OVERTIME_VIEWERS as readonly string[]).includes(profile.role)} />
  );
}
