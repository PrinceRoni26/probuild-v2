"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { EstimateEditor } from "@/features/estimates/components/EstimateEditor";
import { EstimateReviewActions } from "@/features/estimates/components/EstimateReviewActions";
import type { EstimateMoney } from "@/features/estimates/utils/quotation";
import type { EstimateWithItems } from "@/features/projects/server/getProjectWorkspace";
import type { CatalogItemRow, MaterialFormulaRow, PersonOption } from "@/types/app";

/**
 * The CEO's review of a submitted estimate: approve, return, or edit it first (D-131). Editing
 * opens the same editor the estimator uses; the estimate stays submitted, and "Done editing"
 * comes back here with the new totals.
 */
export function CeoEstimateReview({
  projectId, estimate, catalog, formulas, money, vatLabel, replacesBaseline, engineers, defaultSiteEngineerId, children,
}: {
  projectId: string;
  estimate: EstimateWithItems;
  catalog: CatalogItemRow[];
  formulas: MaterialFormulaRow[];
  money: EstimateMoney;
  vatLabel: string;
  replacesBaseline: boolean;
  engineers: PersonOption[];
  defaultSiteEngineerId: string | null;
  /** The read-only estimate (totals and BOQ). */
  children: React.ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const router = useRouter();

  if (editing) {
    return (
      <EstimateEditor key={`ceo-${estimate.id}`} projectId={projectId} estimate={estimate} seed={null} catalog={catalog}
        formulas={formulas} reviewer onDone={() => { setEditing(false); router.refresh(); }} />
    );
  }
  return (
    <>
      <EstimateReviewActions estimateId={estimate.id} version={estimate.version} money={money} vatLabel={vatLabel}
        replacesBaseline={replacesBaseline} engineers={engineers} defaultSiteEngineerId={defaultSiteEngineerId}
        onEdit={catalog.length || estimate.boq.length ? () => setEditing(true) : undefined} />
      {children}
    </>
  );
}
