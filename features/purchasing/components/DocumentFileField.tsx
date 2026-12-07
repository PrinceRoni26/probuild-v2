"use client";

import { useState } from "react";
import { Upload } from "lucide-react";
import { FieldLabelText } from "@/components/app/FormField";

/** Dashed "Choose file" box (PDF, PNG or JPEG up to 10 MB). The input stays keyboard-focusable. */
export function DocumentFileField({
  id, label, name = "file", optional = false,
}: { id: string; label: string; name?: string; optional?: boolean }) {
  const [fileName, setFileName] = useState<string | null>(null);
  return (
    <div className="grid gap-1.5">
      <span className="flex items-center gap-1.5 text-sm font-medium" id={`${id}-label`}><FieldLabelText label={optional && !/\(optional\)/i.test(label) ? `${label} (optional)` : label} required={!optional} /></span>
      <label htmlFor={id}
        className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-input px-4 py-3 focus-within:ring-3 focus-within:ring-ring/50 hover:bg-muted/40 has-[input[aria-invalid=true]]:border-solid has-[input[aria-invalid=true]]:border-destructive has-[input[aria-invalid=true]]:ring-3 has-[input[aria-invalid=true]]:ring-destructive/20">
        <Upload aria-hidden className="size-5 text-primary" />
        <span className="grid">
          <span className="font-semibold text-primary">{fileName ?? "Choose file"}</span>
          <span className="text-xs text-muted-foreground">PDF, PNG or JPEG, up to 10 MB</span>
        </span>
        <input id={id} name={name} type="file" required={!optional} accept="application/pdf,image/png,image/jpeg" aria-labelledby={`${id}-label`}
          className="sr-only" onChange={(event) => setFileName(event.currentTarget.files?.[0]?.name ?? null)} />
      </label>
      <p id={`${id}-error`} aria-live="polite" className="text-xs font-medium text-danger empty:hidden" />
    </div>
  );
}
