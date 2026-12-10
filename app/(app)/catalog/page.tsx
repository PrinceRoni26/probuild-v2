import { ESTIMATOR_ROLES } from "@/lib/auth/routeAccess";
import { requireRole } from "@/lib/auth/session";
import { PageHeader } from "@/components/app/PageHeader";
import { getCatalog } from "@/features/catalog/server/getCatalog";
import { CatalogManager } from "@/features/catalog/components/CatalogManager";
import { getMyFormulas } from "@/features/estimates/server/getMyFormulas";

export default async function CatalogPage() {
  await requireRole("ceo", ...ESTIMATOR_ROLES);
  const [items, formulas] = await Promise.all([getCatalog(), getMyFormulas()]);
  return (
    <>
      <PageHeader
        title="Cost Catalog"
        description="Standard items and rates. Estimate lines copy these values, so later price changes do not alter saved estimates."
      />
      <CatalogManager items={items} formulas={formulas} />
    </>
  );
}
