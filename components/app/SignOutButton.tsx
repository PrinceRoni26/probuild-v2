"use client";

import { useFormStatus } from "react-dom";
import { Loader2, LogOut } from "lucide-react";
import { signOutAction } from "@/actions/auth";
import { cn } from "@/lib/utils";

function Inner({ className }: { className: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-busy={pending || undefined} className={cn(className, "disabled:opacity-70")}>
      {pending ? <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> : <LogOut aria-hidden className="size-4" />}
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}

/** Sign out with a spinner while the server ends the session. */
export function SignOutButton({ className }: { className: string }) {
  return (
    <form action={signOutAction}>
      <Inner className={className} />
    </form>
  );
}
