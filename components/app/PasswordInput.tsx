"use client";

import { useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Password box with an eye button inside it that shows or hides what was typed (D-095).
 * Pass `shown` + `onShownChange` to control several boxes together; otherwise each box keeps its own state.
 */
export function PasswordInput({
  className, shown, onShownChange, ...props
}: Omit<ComponentProps<typeof Input>, "type"> & { shown?: boolean; onShownChange?: (shown: boolean) => void }) {
  const [own, setOwn] = useState(false);
  const visible = shown ?? own;
  const toggle = () => (onShownChange ? onShownChange(!visible) : setOwn(!visible));
  return (
    <div className="relative">
      <Input {...props} type={visible ? "text" : "password"} autoCapitalize="none" spellCheck={false} className={cn("pr-11", className)} />
      <button
        type="button"
        onClick={toggle}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        aria-controls={props.id}
        className="absolute top-1/2 right-1 grid size-9 -translate-y-1/2 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {visible ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
      </button>
    </div>
  );
}
