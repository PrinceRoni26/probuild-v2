"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { deleteClientFormatAction, listClientFormatsAction, saveClientFormatAction, type ClientFormat } from "@/actions/clientBoq";
import type { ClientLayout } from "@/features/estimates/utils/clientBoq/types";

/** The saved client formats (D-150): loaded when "Generate PDF" opens; save and delete. */
export function useClientFormats() {
  const [formats, setFormats] = useState<ClientFormat[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void listClientFormatsAction().then((result) => {
      if (!live) return;
      if (result.ok) setFormats(result.data);
      else { setFormats([]); toast.error(result.error); }
    });
    return () => { live = false; };
  }, []);

  async function save(file: File, name: string, layout: ClientLayout): Promise<ClientFormat | null> {
    setSaving(true);
    const form = new FormData();
    form.set("file", file);
    form.set("name", name);
    form.set("layout", JSON.stringify(layout));
    const result = await saveClientFormatAction(form);
    setSaving(false);
    if (!result.ok) {
      toast.error(result.error);
      return null;
    }
    setFormats((current) => [result.data, ...(current ?? [])]);
    toast.success(`Format "${result.data.name}" saved. It is offered for every estimate.`);
    return result.data;
  }

  async function remove(format: ClientFormat) {
    setDeleting(format.id);
    const result = await deleteClientFormatAction(format.id);
    setDeleting(null);
    if (!result.ok) {
      toast.error(result.error);
      return false;
    }
    setFormats((current) => (current ?? []).filter((each) => each.id !== format.id));
    toast.success(`Format "${format.name}" deleted.`);
    return true;
  }

  return { formats, saving, deleting, save, remove };
}
