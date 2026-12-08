"use client";

import { useActionState, useEffect } from "react";
import { toast } from "sonner";
import { signInAction, type SignInState } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/app/FormField";
import { PasswordInput } from "@/components/app/PasswordInput";
import { Notice } from "@/components/app/PageHeader";

export function LoginForm({ next, initialError }: { next?: string; initialError: string | null }) {
  const [state, formAction, pending] = useActionState<SignInState, FormData>(signInAction, {
    error: initialError,
  });

  // Sign-in errors also show as a toast, like every other form (D-050).
  useEffect(() => {
    if (state.error) toast.error(state.error, { id: "sign-in" });
  }, [state]);

  return (
    <div className="w-full max-w-sm">
      <h1 className="text-2xl font-semibold">Sign in to ProBuild</h1>
      <p className="mt-1 text-sm text-muted-foreground">Use your ProBuild username and password.</p>
      <form action={formAction} className="mt-8 grid gap-5">
        <input type="hidden" name="next" value={next ?? ""} />
        <FormField label="Username" htmlFor="username">
          <Input id="username" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false}
            className="h-10" autoFocus required />
        </FormField>
        <FormField label="Password" htmlFor="password">
          <PasswordInput id="password" name="password" autoComplete="current-password" className="h-10" required />
        </FormField>
        {state.error ? <Notice tone="danger">{state.error}</Notice> : null}
        <Button type="submit" loading={pending} size="lg" className="w-full">
          {pending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
      <p className="mt-8 text-xs text-muted-foreground">Forgot your password? Ask your administrator to reset it.</p>
    </div>
  );
}
