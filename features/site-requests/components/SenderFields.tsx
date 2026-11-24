"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/app/FormField";

export type Sender = { name: string; phone: string };

/** Name and phone, remembered on this phone. Collapsed to one line once known. */
export function SenderFields({ sender, onChange }: { sender: Sender; onChange: (sender: Sender) => void }) {
  const known = sender.name.trim().length >= 2 && sender.phone.trim().length >= 7;
  const [editing, setEditing] = useState(!known);

  if (!editing) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
        <span>Sending as <strong>{sender.name}</strong> · {sender.phone}</span>
        <button type="button" onClick={() => setEditing(true)}
          className="min-h-9 rounded-md px-2 font-medium text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          Change
        </button>
      </div>
    );
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <FormField label="Your name" htmlFor="sender-name">
        <Input id="sender-name" className="h-11" autoComplete="name" value={sender.name} maxLength={100} required
          onChange={(event) => onChange({ ...sender, name: event.target.value })} />
      </FormField>
      <FormField label="Phone number" htmlFor="sender-phone" hint="So the office can call you back.">
        <Input id="sender-phone" className="h-11" type="tel" inputMode="tel" autoComplete="tel" placeholder="09XX XXX XXXX"
          value={sender.phone} maxLength={20} required onChange={(event) => onChange({ ...sender, phone: event.target.value })} />
      </FormField>
    </div>
  );
}
