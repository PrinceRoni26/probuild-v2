"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { PoPaymentTerms } from "@/types/app";

/**
 * The payment terms each supplier was given on its latest PO (D-052), so a new PO for
 * the same supplier starts with them. Keyed by lower-case supplier name.
 */
const SupplierTermsContext = createContext<Record<string, PoPaymentTerms>>({});

export function SupplierTermsProvider({ terms, children }: { terms: Record<string, PoPaymentTerms>; children: ReactNode }) {
  return <SupplierTermsContext.Provider value={terms}>{children}</SupplierTermsContext.Provider>;
}

export function useSupplierTerms(supplierName: string): PoPaymentTerms | null {
  return useContext(SupplierTermsContext)[supplierKey(supplierName)] ?? null;
}

export function supplierKey(name: string) {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}
