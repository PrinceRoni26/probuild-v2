"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/** The no-login link foremen use to request materials and track status (D-035/D-041). */
export function ForemanLinkCard() {
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- needs the browser's address */
    setUrl(`${window.location.origin}/request`);
    setCanShare(typeof navigator.share === "function");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Link copied. Send it to your foremen.");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy. Press and hold the link to copy it.");
    }
  }

  return (
    <div className="grid gap-3">
      <p className="rounded-lg border bg-muted/40 px-3 py-2.5 font-mono text-sm break-all select-all">{url || "…"}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" className="h-11" onClick={copy}>{copied ? <Check aria-hidden /> : <Copy aria-hidden />} {copied ? "Copied" : "Copy link"}</Button>
        {canShare ? (
          <Button variant="outline" className="h-11" onClick={() => navigator.share({ title: "ProBuild — request materials", url }).catch(() => undefined)}>
            <Share2 aria-hidden /> Share
          </Button>
        ) : null}
      </div>
    </div>
  );
}
