import { requireRole } from "@/lib/auth/session";
import { ROLE_LABELS } from "@/lib/auth/routeAccess";
import { signOutAction } from "@/actions/auth";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";

export default async function SettingsPage() {
  const { profile } = await requireRole();
  return (
    <>
      <PageHeader title="Settings" description="Your account." />
      <dl className="grid max-w-md grid-cols-[8rem_1fr] gap-y-2 text-sm">
        <dt className="text-muted-foreground">Name</dt>
        <dd>{profile.full_name}</dd>
        <dt className="text-muted-foreground">Username</dt>
        <dd>{profile.username}</dd>
        <dt className="text-muted-foreground">Role</dt>
        <dd>{ROLE_LABELS[profile.role]}</dd>
      </dl>
      <form action={signOutAction}>
        <Button type="submit" variant="outline">Sign out</Button>
      </form>
    </>
  );
}
