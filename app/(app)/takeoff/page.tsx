import type { Metadata } from "next";
import { ENGINEER_ROLES } from "@/lib/auth/routeAccess";
import { requireRole } from "@/lib/auth/session";
import { TakeoffFullscreen } from "@/features/takeoff/components/TakeoffFullscreen";

export const metadata: Metadata = { title: "ProPlan" };

/**
 * ProPlan, plan takeoff in beta (D-153). Opens full screen over the app; Esc goes back.
 * The tool is the static page in public/demo/takeoff (D-152). It runs in the browser only:
 * highlights stay in this browser and an opened PDF is never uploaded.
 */
export default async function TakeoffPage() {
  await requireRole("ceo", ...ENGINEER_ROLES);
  return <TakeoffFullscreen />;
}
