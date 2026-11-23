import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { ROLE_HOME } from "@/lib/auth/routeAccess";

export default async function RootPage() {
  const session = await getSession();
  redirect(session ? ROLE_HOME[session.profile.role] : "/auth/login");
}
