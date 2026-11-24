"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { submitSiteRequestAction, type SiteRequestReceipt } from "@/actions/siteRequests";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField, NativeSelect } from "@/components/app/FormField";
import { Notice } from "@/components/app/PageHeader";
import { cn } from "@/lib/utils";
import { addDays, readSender, saveSender } from "@/features/site-requests/utils/shrinkPhoto";
import { SiteRequestLines, type DraftLine } from "@/features/site-requests/components/SiteRequestLines";
import { SitePhotoPicker } from "@/features/site-requests/components/SitePhotoPicker";
import type { PublicProject } from "@/features/site-requests/types";

const blankLine = (): DraftLine => ({ key: crypto.randomUUID(), itemName: "", quantity: "", unit: "" });

export function SiteRequestForm({ projects, today }: { projects: PublicProject[]; today: string }) {
  const [projectId, setProjectId] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [neededBy, setNeededBy] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DraftLine[]>(() => [blankLine()]);
  const [photos, setPhotos] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<SiteRequestReceipt | null>(null);
  const [pending, startTransition] = useTransition();

  // Remember who is sending on this phone, so the next request is faster.
  useEffect(() => {
    const saved = readSender();
    /* eslint-disable react-hooks/set-state-in-effect -- one-time restore from device storage */
    setName(saved.name);
    setPhone(saved.phone);
    if (projects.some((project) => project.id === saved.projectId)) setProjectId(saved.projectId);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [projects]);

  const quickDates = [
    { label: "Today", value: today },
    { label: "Tomorrow", value: addDays(today, 1) },
    { label: "In 3 days", value: addDays(today, 3) },
    { label: "Next week", value: addDays(today, 7) },
  ];

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const form = new FormData();
    form.set("website", String(new FormData(event.currentTarget).get("website") ?? ""));
    form.set("projectId", projectId);
    form.set("name", name);
    form.set("phone", phone);
    form.set("neededBy", neededBy);
    form.set("notes", notes);
    form.set("lines", JSON.stringify(lines.map(({ itemName, quantity, unit }) => ({ itemName, quantity, unit }))));
    photos.forEach((photo) => form.append("photos", photo));
    startTransition(async () => {
      const result = await submitSiteRequestAction(form);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      saveSender({ name, phone, projectId });
      setSent(result.data);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  function another() {
    setSent(null);
    setLines([blankLine()]);
    setPhotos([]);
    setNotes("");
    setNeededBy("");
  }

  if (sent) {
    return (
      <div role="status" className="grid justify-items-center gap-4 rounded-xl border bg-card p-6 text-center shadow-xs">
        <CircleCheck aria-hidden className="size-12 text-success" />
        <div>
          <h2 className="font-heading text-xl font-semibold text-brand-deep">Request #{sent.requestNo} sent</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {sent.engineerName} will check it and send it on for approval. Keep the number in case you need to follow up.
          </p>
        </div>
        <Button size="lg" className="h-11 w-full" onClick={another}>Send another request</Button>
      </div>
    );
  }

  if (projects.length === 0) {
    return <Notice tone="warning">No project is taking site requests right now. Contact your site engineer.</Notice>;
  }

  return (
    <form onSubmit={submit} className="grid gap-5 rounded-xl border bg-card p-4 shadow-xs sm:p-6" aria-busy={pending}>
      {/* Bot trap: hidden from people and screen readers. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="website">Website</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <FormField label="Project" htmlFor="site-project">
        <NativeSelect id="site-project" className="h-11 text-base" value={projectId} required onChange={(event) => setProjectId(event.target.value)}>
          <option value="" disabled>Choose the project</option>
          {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
        </NativeSelect>
      </FormField>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Your name" htmlFor="site-name">
          <Input id="site-name" className="h-11" autoComplete="name" value={name} maxLength={100} required onChange={(event) => setName(event.target.value)} />
        </FormField>
        <FormField label="Phone number" htmlFor="site-phone" hint="So the engineer can call you back.">
          <Input id="site-phone" className="h-11" type="tel" inputMode="tel" autoComplete="tel" placeholder="09XX XXX XXXX"
            value={phone} maxLength={20} required onChange={(event) => setPhone(event.target.value)} />
        </FormField>
      </div>

      <SiteRequestLines lines={lines} onChange={setLines} />

      <FormField label="Needed by" htmlFor="site-needed">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Quick dates">
          {quickDates.map((option) => (
            <button key={option.label} type="button" onClick={() => setNeededBy(option.value)} aria-pressed={neededBy === option.value}
              className={cn("h-10 rounded-full border px-4 text-sm transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                neededBy === option.value ? "border-primary bg-brand-soft font-semibold text-primary" : "border-input hover:bg-muted")}>
              {option.label}
            </button>
          ))}
        </div>
        <Input id="site-needed" type="date" className="h-11" min={today} value={neededBy} required onChange={(event) => setNeededBy(event.target.value)} />
      </FormField>

      <FormField label="Notes (optional)" htmlFor="site-notes">
        <Textarea id="site-notes" value={notes} maxLength={1000} placeholder="Where to deliver, brand, size…" onChange={(event) => setNotes(event.target.value)} />
      </FormField>

      <SitePhotoPicker photos={photos} onChange={setPhotos} onError={setError} />

      {error ? <Notice tone="danger">{error}</Notice> : null}

      <Button type="submit" size="lg" className="h-12 text-base" loading={pending}>
        {pending ? "Sending…" : "Send request"}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        Have an account? <Link href="/auth/login" className="text-primary underline underline-offset-4">Sign in instead</Link>
      </p>
    </form>
  );
}
