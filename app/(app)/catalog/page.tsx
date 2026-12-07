import { ESTIMATOR_ROLES } from "@/lib/auth/routeAccess";
import { requireRole } from "@/lib/auth/session";
import { PageHeader } from "@/components/app/PageHeader";
import { getCatalog } from "@/features/catalog/server/getCatalog";
import { CatalogManager } from "@/features/catalog/components/CatalogManager";

export default async function CatalogPage() {
  await requireRole("ceo", ...ESTIMATOR_ROLES);
  const items = await getCatalog();
  return (
    <>
      <PageHeader
        title="Cost catalog"
        description="Standard items and rates. Estimate lines copy these values, so later price changes do not alter saved estimates."
      />
      <CatalogManager items={items} />
    </>
  );
}
