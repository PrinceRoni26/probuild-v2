"use client";

import { useState } from "react";
import { flagField } from "@/lib/fieldErrors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/app/FormField";
import { Notice } from "@/components/app/PageHeader";
import { ResponsiveSheet } from "@/components/app/ResponsiveSheet";

export type Sender = { name: string; phone: string };

export const senderReady = (sender: Sender) => sender.name.trim().length >= 2 && /^\+?[0-9]{7,15}$/.test(sender.phone.replace(/[^0-9+]/g, ""));

/** One-time "who are you" step. Saved on this phone so foremen never type it again. */
export function SenderOnboarding({ initial, onSave, onClose }: { initial: Sender; onSave: (sender: Sender) => void; onClose: () => void }) {
  const [name, setName] = useState(initial.name);
  const [phone, setPhone] = useState(initial.phone);
  const [error, setError] = useState<string | null>(null);

  function save(event: React.FormEvent) {
    event.preventDefault();
    const next = { name: name.trim(), phone: phone.trim() };
    setError(null);
    if (next.name.length < 2) return flagField("sender-name", "Enter your name.");
    if (!senderReady(next)) return flagField("sender-phone", "Enter a valid phone number, e.g. 0917 123 4567.");
    onSave(next);
  }

  return (
    <ResponsiveSheet size="sm" title={initial.name ? "Your details" : "Welcome! Who's requesting?"}
      description="Saved on this phone, so you only type it once. The office uses it to call you back."
      onClose={onClose}
      footer={<Button type="submit" form="sender-form" size="lg" className="h-12 w-full text-base">Save and continue</Button>}>
      <form id="sender-form" onSubmit={save} className="grid gap-4">
        <FormField label="Your name" htmlFor="sender-name">
          <Input id="sender-name" name="name" required minLength={2} className="h-12 text-base" autoComplete="name" value={name} maxLength={100} autoFocus
            onChange={(event) => setName(event.target.value)} />
        </FormField>
        <FormField label="Phone number" htmlFor="sender-phone">
          <Input id="sender-phone" name="phone" required className="h-12 text-base" type="tel" inputMode="tel" autoComplete="tel" placeholder="0917 123 4567"
            value={phone} maxLength={20} onChange={(event) => setPhone(event.target.value)} />
        </FormField>
        {error ? <Notice tone="danger">{error}</Notice> : null}
      </form>
    </ResponsiveSheet>
  );
}
