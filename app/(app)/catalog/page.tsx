import { ESTIMATOR_ROLES } from "@/lib/auth/routeAccess";
import { requireRole } from "@/lib/auth/session";
import { PageHeader } from "@/components/app/PageHeader";
import { getCatalog } from "@/features/catalog/server/getCatalog";
import { CatalogManager } from "@/features/catalog/components/CatalogManager";
import { getMyNotes } from "@/features/estimates/server/getMyNotes";

export default async function CatalogPage() {
  await requireRole("ceo", ...ESTIMATOR_ROLES);
  const [items, notes] = await Promise.all([getCatalog(), getMyNotes()]);
  return (
    <>
      <PageHeader
        title="Cost Catalog"
        description="Standard items and rates. Estimate lines copy these values, so later price changes do not alter saved estimates."
      />
      <CatalogManager items={items} notes={notes} />
    </>
  );
}
