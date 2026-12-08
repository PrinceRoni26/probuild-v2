"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { changePasswordAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/app/FormField";
import { Notice } from "@/components/app/PageHeader";
import { useRunAction } from "@/components/app/useRunAction";
import { flagField } from "@/lib/fieldErrors";

export function ChangePasswordForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { pending, run } = useRunAction();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (next.length < 8) return flagField("pw-new", "The new password needs at least 8 characters.");
    if (next !== confirm) return flagField("pw-confirm", "The two new passwords don't match.");
    const ok = await run(() => changePasswordAction({ current, next }), { success: "Password changed." });
    if (ok) {
      setCurrent("");
      setNext("");
      setConfirm("");
    }
  }

  const type = show ? "text" : "password";
  return (
    <form onSubmit={submit} className="grid gap-4">
      <FormField label="Current password" htmlFor="pw-current">
        <Input id="pw-current" name="current" required type={type} autoComplete="current-password" className="h-11" value={current} onChange={(e) => setCurrent(e.target.value)} />
      </FormField>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <FormField label="New password" htmlFor="pw-new" hint="At least 8 characters.">
          <Input id="pw-new" name="next" required minLength={8} type={type} autoComplete="new-password" className="h-11" value={next} onChange={(e) => setNext(e.target.value)} />
        </FormField>
        <FormField label="Confirm new password" htmlFor="pw-confirm">
          <Input id="pw-confirm" name="confirm" required type={type} autoComplete="new-password" className="h-11" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </FormField>
      </div>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" className="h-11 px-5" loading={pending}>{pending ? "Saving…" : "Change password"}</Button>
        <Button type="button" variant="ghost" className="h-11" onClick={() => setShow((value) => !value)} aria-pressed={show}>
          {show ? <EyeOff aria-hidden /> : <Eye aria-hidden />} {show ? "Hide passwords" : "Show passwords"}
        </Button>
      </div>
    </form>
  );
}
