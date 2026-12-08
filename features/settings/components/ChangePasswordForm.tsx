"use client";

import { useState } from "react";
import { changePasswordAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/app/FormField";
import { Notice } from "@/components/app/PageHeader";
import { PasswordInput } from "@/components/app/PasswordInput";
import { useRunAction } from "@/components/app/useRunAction";
import { flagField } from "@/lib/fieldErrors";
import { PasswordStrength } from "@/features/settings/components/PasswordStrength";

/** `avoid`: the user's own username and name, flagged as easy to guess in the strength meter (D-095). */
export function ChangePasswordForm({ avoid = [] }: { avoid?: string[] }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { pending, run } = useRunAction();
  const mismatch = confirm.length > 0 && next !== confirm;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (next.length < 8) return flagField("pw-new", "The new password needs at least 8 characters.");
    if (next === current) return flagField("pw-new", "Choose a password different from your current one.");
    if (next !== confirm) return flagField("pw-confirm", "The two new passwords don't match.");
    const ok = await run(() => changePasswordAction({ current, next }), { success: "Password changed." });
    if (ok) {
      setCurrent("");
      setNext("");
      setConfirm("");
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <FormField label="Current password" htmlFor="pw-current">
        <PasswordInput id="pw-current" name="current" required autoComplete="current-password" className="h-11" value={current} onChange={(e) => setCurrent(e.target.value)} />
      </FormField>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <FormField label="New password" htmlFor="pw-new">
            <PasswordInput id="pw-new" name="next" required minLength={8} maxLength={72} autoComplete="new-password" className="h-11"
              aria-describedby="pw-strength" value={next} onChange={(e) => setNext(e.target.value)} />
          </FormField>
          <PasswordStrength id="pw-strength" value={next} avoid={avoid} />
        </div>
        <FormField label="Confirm new password" htmlFor="pw-confirm">
          <PasswordInput id="pw-confirm" name="confirm" required autoComplete="new-password" className="h-11"
            aria-invalid={mismatch || undefined} aria-describedby="pw-match" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          <p id="pw-match" aria-live="polite" className={`text-xs empty:hidden ${mismatch ? "text-danger" : "text-success"}`}>
            {mismatch ? "Doesn't match the new password yet." : confirm && next === confirm ? "Passwords match." : ""}
          </p>
        </FormField>
      </div>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <div>
        <Button type="submit" className="h-11 px-5" loading={pending}>{pending ? "Saving…" : "Change password"}</Button>
      </div>
    </form>
  );
}
