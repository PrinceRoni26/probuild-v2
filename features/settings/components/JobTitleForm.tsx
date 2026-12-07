"use client";

import { useState } from "react";
import { setJobTitleAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useRunAction } from "@/components/app/useRunAction";

/** Job title printed under "Prepared by" on the BOQ quotation PDF (D-059). */
export function JobTitleForm({ initial }: { initial: string }) {
  const [title, setTitle] = useState(initial);
  const { pending, run } = useRunAction();
  return (
    <form className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => { event.preventDefault(); run(() => setJobTitleAction({ title }), { success: "Job title saved." }); }}>
      <Input aria-label="Job title" className="max-w-xs" maxLength={80} placeholder="e.g. Quantity Surveyor" value={title}
        onChange={(e) => setTitle(e.target.value)} />
      <Button type="submit" variant="outline" loading={pending} disabled={title.trim() === initial.trim()}>Save</Button>
    </form>
  );
}
