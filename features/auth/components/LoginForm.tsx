"use client";

import { useActionState } from "react";
import { signInAction, type SignInState } from "@/actions/auth";
import Link from "next/link";
import { ClipboardList, PackagePlus } from "lucide-react";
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
      <div className="mt-8 grid gap-3 rounded-xl border border-primary/20 bg-brand-soft p-4">
        <div>
          <p className="text-sm font-semibold text-brand-deep">On site? No login needed</p>
          <p className="text-sm text-muted-foreground">Request materials straight to the CEO, and follow them until delivery.</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Link href="/request?tab=plan" className={cn(buttonVariants({ size: "lg" }), "h-11")}>
            <PackagePlus aria-hidden /> Request materials
          </Link>
          <Link href="/request?tab=status" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 bg-card")}>
            <ClipboardList aria-hidden /> Track status
          </Link>
        </div>
      </div>
      <p className="mt-6 text-xs text-muted-foreground">Forgot your password? Ask your administrator to reset it.</p>
    </div>
  );
}
