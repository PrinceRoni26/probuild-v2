"use client";

import { useFormStatus } from "react-dom";
import { Loader2, LogOut } from "lucide-react";
import { signOutAction } from "@/actions/auth";
import { cn } from "@/lib/utils";

function Inner({ className, labelClassName, title }: { className: string; labelClassName?: string; title?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" title={title} disabled={pending} aria-busy={pending || undefined} className={cn(className, "disabled:opacity-70")}>
      {pending ? <Loader2 aria-hidden className="size-4 shrink-0 animate-spin motion-reduce:animate-none" /> : <LogOut aria-hidden className="size-4 shrink-0" />}
      <span className={cn("min-w-0", labelClassName)}>{pending ? "Signing out…" : "Sign out"}</span>
    </button>
  );
}

/** Sign out with a spinner while the server ends the session. */
export function SignOutButton({ className, labelClassName, title }: { className: string; labelClassName?: string; title?: string }) {
  return (
    <form action={signOutAction}>
      <Inner className={className} labelClassName={labelClassName} title={title} />
    </form>
  );
}
