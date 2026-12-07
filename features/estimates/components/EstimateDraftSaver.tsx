"use client";

import { createContext, useContext, useRef, type MutableRefObject, type ReactNode } from "react";

/**
 * Lets the files panel save the draft before the first upload (D-052): the editor
 * registers its "check and save" here; the panel calls it and gets the new estimate id.
 */
type Saver = () => Promise<string | null>;
const DraftSaverContext = createContext<MutableRefObject<Saver | null> | null>(null);

export function EstimateDraftSaverProvider({ children }: { children: ReactNode }) {
  const saver = useRef<Saver | null>(null);
  return <DraftSaverContext.Provider value={saver}>{children}</DraftSaverContext.Provider>;
}

export function useDraftSaverRef() {
  return useContext(DraftSaverContext);
}
