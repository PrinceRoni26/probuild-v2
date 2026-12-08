"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { markServerFieldErrors } from "@/lib/fieldErrors";
import { getDocumentUrlAction, removeDocumentAction, uploadDocumentAction } from "@/actions/documents";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField, NativeSelect } from "@/components/app/FormField";
import { EmptyState } from "@/components/app/PageHeader";
import { ReasonDialog } from "@/components/app/ReasonDialog";
import { useRunAction } from "@/components/app/useRunAction";
import { formatDateTime } from "@/lib/dates";
import type { DocumentCategory, ProjectDocumentRow } from "@/types/app";
import { ListPagination, ListToolbar, NoMatches, useListView } from "@/components/app/ListControls";

const CATEGORIES: { value: DocumentCategory; label: string }[] = [
  { value: "plans", label: "Plans" },
  { value: "contracts", label: "Contracts" },
  { value: "permits", label: "Permits" },
  { value: "reports", label: "Reports" },
  { value: "photos", label: "Photos" },
  { value: "forms", label: "Forms" },
  { value: "other", label: "Other" },
];

function formatSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
}

export function DocumentsList({
  projectId, documents, canUpload, viewerId, isCeo, names,
}: {
  projectId: string;
  documents: ProjectDocumentRow[];
  canUpload: boolean;
  viewerId: string;
  isCeo: boolean;
  names: Record<string, string>;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const view = useListView(documents, {
    search: (document) => `${document.file_name} ${names[document.uploaded_by] ?? ""}`,
    filters: { category: { label: "Type", allLabel: "All types", value: (document) => document.category,
      labels: Object.fromEntries(CATEGORIES.map((category) => [category.value, category.label])), order: CATEGORIES.map((category) => category.value) } },
  });
  const [removing, setRemoving] = useState<ProjectDocumentRow | null>(null);
  const { pending, run, isRunning } = useRunAction();

  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    data.set("projectId", projectId);
    const ok = await run(() => uploadDocumentAction(data), { success: "Document uploaded.", key: "upload" });
    if (ok) formRef.current?.reset();
  }

  async function download(document: ProjectDocumentRow) {
    const result = await getDocumentUrlAction(document.id);
    if (!result.ok) {
      toast.error(result.error);
      if (result.fieldErrors) markServerFieldErrors(result.fieldErrors);
    }
    else window.open(result.data, "_blank", "noopener");
  }

  return (
    <div className="grid gap-4">
      {canUpload ? (
        <form ref={formRef} onSubmit={upload} className="grid gap-3 rounded-xl border bg-card p-4 shadow-xs sm:grid-cols-[10rem_1fr_auto] sm:items-end">
          <FormField label="Category" htmlFor="doc-category">
            <NativeSelect id="doc-category" name="category" defaultValue="plans">
              {CATEGORIES.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}
            </NativeSelect>
          </FormField>
          <FormField label="File (PDF, Word, Excel, PNG, JPEG · max 10 MB)" htmlFor="doc-file">
            <Input id="doc-file" name="file" type="file" required
              accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg" />
          </FormField>
          <Button type="submit" loading={isRunning("upload")} disabled={pending}>{isRunning("upload") ? "Uploading…" : "Upload"}</Button>
        </form>
      ) : null}
      {documents.length === 0 ? <EmptyState title="No documents yet." /> : <ListToolbar view={view} placeholder="File name or uploader" />}
      {documents.length > 0 && view.visible.length === 0 ? <NoMatches view={view} /> : null}
      <ul className={view.visible.length ? "divide-y rounded-xl border bg-card shadow-xs" : "hidden"}>
        {view.pages.pageItems.map((document) => (
          <li key={document.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 transition-colors hover:bg-muted/40">
            <div className="min-w-0">
              <button type="button" onClick={() => download(document)} className="truncate text-left font-medium hover:underline">
                {document.file_name}
              </button>
              <p className="text-xs text-muted-foreground">
                {CATEGORIES.find((category) => category.value === document.category)?.label} · {formatSize(document.file_size)} ·{" "}
                {names[document.uploaded_by] ?? "Unknown"} · {formatDateTime(document.created_at)}
              </p>
            </div>
            {isCeo || document.uploaded_by === viewerId ? (
              <Button size="sm" variant="ghost" onClick={() => setRemoving(document)}>Remove</Button>
            ) : null}
          </li>
        ))}
      </ul>
      <ListPagination view={view} label="documents" />
      <ReasonDialog
        open={Boolean(removing)}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={`Remove ${removing?.file_name ?? "document"}?`}
        description="It is hidden from the list but kept in the audit history."
        confirmLabel="Remove"
        requireReason={false}
        destructive
        pending={isRunning("remove")}
        onConfirm={(reason) =>
          removing ? run(() => removeDocumentAction({ id: removing.id, reason }), { success: "Document removed.", key: "remove" }) : Promise.resolve(false)
        }
      />
    </div>
  );
}
