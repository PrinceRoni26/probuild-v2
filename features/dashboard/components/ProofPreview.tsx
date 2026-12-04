"use client";

import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { getExpenseProofUrlAction } from "@/actions/accounting";
import { Button } from "@/components/ui/button";

/** Shows an expense's proof inline (image or PDF) so the CEO can check it before approving. */
export function ProofPreview({ proof }: { proof: { expenseId: string; fileName: string; mimeType: string } }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    getExpenseProofUrlAction({ id: proof.expenseId, view: true }).then((result) => {
      if (!live) return;
      if (result.ok) setUrl(result.data);
      else setError(result.error);
    });
    return () => {
      live = false;
    };
  }, [proof.expenseId]);

  async function download() {
    const result = await getExpenseProofUrlAction({ id: proof.expenseId });
    if (result.ok) window.open(result.data, "_blank", "noopener");
  }

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Proof</h3>
        <Button size="sm" variant="link" className="h-auto px-0" onClick={download}>
          <FileText aria-hidden /> {proof.fileName}
        </Button>
      </div>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {!url && !error ? <div className="h-48 animate-pulse rounded-lg bg-muted" aria-label="Loading proof" /> : null}
      {url && proof.mimeType.startsWith("image/") ? (
        // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL, not a static asset
        <img src={url} alt={`Proof: ${proof.fileName}`} className="max-h-96 w-full rounded-lg border object-contain" />
      ) : null}
      {url && proof.mimeType === "application/pdf" ? (
        <iframe src={url} title={`Proof: ${proof.fileName}`} className="h-96 w-full rounded-lg border" />
      ) : null}
    </div>
  );
}
