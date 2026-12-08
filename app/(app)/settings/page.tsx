import { requireRole } from "@/lib/auth/session";
import { canEstimate, canRunSite, ROLE_LABELS } from "@/lib/auth/routeAccess";
import { PageHeader } from "@/components/app/PageHeader";
import { SignOutButton } from "@/components/app/SignOutButton";
import { AlertSettings } from "@/features/notifications/components/AlertSettings";
import { SettingsSection } from "@/features/settings/components/SettingsSection";
import { ChangePasswordForm } from "@/features/settings/components/ChangePasswordForm";
import { ForemanLinkCard } from "@/features/settings/components/ForemanLinkCard";
import { JobTitleForm } from "@/features/settings/components/JobTitleForm";
import { createClient } from "@/lib/supabase/server";

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");

export default async function SettingsPage() {
  const { profile } = await requireRole();
  const sharesForemanLink = profile.role === "ceo" || canRunSite(profile.role);
  const showsJobTitle = canEstimate(profile.role);
  const { data: me } = showsJobTitle
    ? await (await createClient()).from("profiles").select("job_title").eq("id", profile.id).maybeSingle()
    : { data: null };

  return (
    <>
      <PageHeader title="Settings" description="Your account, notifications and password." />

      <SettingsSection title="Profile" description="Ask your administrator to change your name or role.">
        <div className="flex items-center gap-4">
          <span aria-hidden className="flex size-14 shrink-0 items-center justify-center rounded-full bg-brand-soft font-heading text-lg font-semibold text-primary">
            {initials(profile.full_name)}
          </span>
          <dl className="grid min-w-0 gap-0.5">
            <dt className="sr-only">Name</dt>
            <dd className="truncate text-lg font-semibold">{profile.full_name}</dd>
            <dt className="sr-only">Username and role</dt>
            <dd className="text-sm text-muted-foreground">@{profile.username} · {ROLE_LABELS[profile.role]}</dd>
          </dl>
        </div>
      </SettingsSection>

      {showsJobTitle ? (
        <SettingsSection title="Job title" description="Printed under your name as “Prepared by” on BOQ quotations.">
          <JobTitleForm initial={me?.job_title ?? ""} />
        </SettingsSection>
      ) : null}

      <SettingsSection title="Notifications" description="Sound and vibration for new updates on this device, and pop-ups when ProBuild is closed.">
        <AlertSettings />
      </SettingsSection>

      {sharesForemanLink ? (
        <SettingsSection title="Foreman link" description="Foremen request materials and track them here, without an account. Send them this link.">
          <ForemanLinkCard />
        </SettingsSection>
      ) : null}

      <SettingsSection title="Password" description="Use at least 8 characters. You stay signed in on this device.">
        <ChangePasswordForm avoid={[profile.username, ...profile.full_name.split(/\s+/)]} />
      </SettingsSection>

      <SettingsSection title="Sign out" description="Sign out of ProBuild on this device.">
        <SignOutButton className="inline-flex h-11 items-center gap-2 rounded-lg border border-border bg-background px-4 text-sm font-medium transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none" />
      </SettingsSection>
    </>
  );
}
