"use client";

import { useActionState } from "react";
import { signInAction, type SignInState } from "@/actions/auth";
import Link from "next/link";
import { PackagePlus } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/app/FormField";
import { Notice } from "@/components/app/PageHeader";

export function LoginForm({ next, initialError }: { next?: string; initialError: string | null }) {
  const [state, formAction, pending] = useActionState<SignInState, FormData>(signInAction, {
    error: initialError,
  });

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
          <Input id="password" name="password" type="password" autoComplete="current-password" className="h-10" required />
        </FormField>
        {state.error ? <Notice tone="danger">{state.error}</Notice> : null}
        <Button type="submit" loading={pending} size="lg" className="w-full">
          {pending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
      <div className="mt-8 grid gap-2 rounded-xl border border-primary/20 bg-brand-soft p-4">
        <p className="text-sm font-semibold text-brand-deep">On site and need materials?</p>
        <p className="text-sm text-muted-foreground">Send a request without signing in. Your site engineer checks it first.</p>
        <Link href="/request" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "mt-1 h-11 w-full bg-card")}>
          <PackagePlus aria-hidden /> Request materials — no login
        </Link>
      </div>
      <p className="mt-6 text-xs text-muted-foreground">Forgot your password? Ask your administrator to reset it.</p>
    </div>
  );
}
