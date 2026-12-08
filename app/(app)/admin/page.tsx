import { requireRole } from "@/lib/auth/session";
import { PageHeader } from "@/components/app/PageHeader";
import { getUsers } from "@/features/users/server/getUsers";
import { UserManager } from "@/features/users/components/UserManager";

export const metadata = { title: "Users" };

/** User management (D-091): add accounts, change role or active status, reset passwords. Admin only. */
export default async function Page() {
  const { userId } = await requireRole("admin");
  const users = await getUsers();
  return (
    <>
      <PageHeader title="Users" description="Add accounts, change roles, deactivate people who left, and reset passwords." />
      <UserManager users={users} viewerId={userId} />
    </>
  );
}
