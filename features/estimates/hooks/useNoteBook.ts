"use client";

import { useState } from "react";
import { toast } from "sonner";
import { saveMaterialNoteAction } from "@/actions/notes";
import type { MaterialNoteRow } from "@/types/app";

type Note = { body: string; version: number };

/**
 * The viewer's own material notepads (D-141), keyed by catalog item. Saving updates this list in
 * place, so an open dialog keeps its state.
 */
export function useNoteBook(initial: MaterialNoteRow[]) {
  const [notes, setNotes] = useState(() => new Map<string, Note>(initial.map((note) => [note.catalog_item_id, { body: note.body, version: note.version }])));

  async function save(catalogItemId: string, body: string) {
    const current = notes.get(catalogItemId);
    const result = await saveMaterialNoteAction({ catalogItemId, version: current?.version ?? null, body });
    if (!result.ok) {
      toast.error(result.error);
      return false;
    }
    setNotes((map) => new Map(map).set(catalogItemId, { body, version: result.data.version }));
    toast.success("Notepad saved.");
    return true;
  }

  return {
    get: (catalogItemId: string) => notes.get(catalogItemId) ?? null,
    /** True when this material has notes written in it. */
    has: (catalogItemId: string) => Boolean(notes.get(catalogItemId)?.body.trim()),
    save,
  };
}

export type NoteBook = ReturnType<typeof useNoteBook>;
