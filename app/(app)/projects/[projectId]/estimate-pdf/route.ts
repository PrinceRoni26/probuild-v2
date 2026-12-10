import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { ESTIMATOR_ROLES } from "@/lib/auth/routeAccess";
import { createClient } from "@/lib/supabase/server";
import { BUSINESS_TIME_ZONE } from "@/lib/dates";
import { storedBoqCents } from "@/features/estimates/utils/estimateLines";
import { computeQuotation, estimateVat, storedQuoteNumbers } from "@/features/estimates/utils/quotation";
import { detailedItems } from "@/features/estimates/utils/detailedEstimate";
import { buildQuotationPdf } from "@/features/estimates/server/quotationPdf";
import { buildDetailedEstimatePdf } from "@/features/estimates/server/detailedEstimatePdf";
import type { BoqItemWithLines } from "@/types/app";

const ALLOWED = new Set<string>(["ceo", ...ESTIMATOR_ROLES]);

/**
 * GET /projects/[projectId]/estimate-pdf?estimate=<id> — the BOQ quotation PDF (D-059).
 * Add `&detailed=1` for the detailed estimate in the DE tab's layout (D-134).
 * CEO and estimators; reads go through RLS. No watermark at any stage (D-075).
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ projectId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/auth/login", request.url));
  if (!ALLOWED.has(session.profile.role)) return new NextResponse("You are not allowed to do this.", { status: 403 });

  const { projectId } = await params;
  const estimateId = request.nextUrl.searchParams.get("estimate") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(projectId) || !/^[0-9a-f-]{36}$/i.test(estimateId)) {
    return new NextResponse("Estimate not found.", { status: 404 });
  }

  const supabase = await createClient();
  const [{ data: project }, { data: estimate }] = await Promise.all([
    supabase.from("projects").select("name, location, client_name").eq("id", projectId).maybeSingle(),
    supabase.from("estimates").select("*, boq:estimate_boq_items(*, lines:estimate_items(*))")
      .eq("id", estimateId).eq("project_id", projectId).maybeSingle(),
  ]);
  if (!project || !estimate) return new NextResponse("Estimate not found.", { status: 404 });
  const { data: author } = await supabase.from("profiles").select("full_name, job_title").eq("id", estimate.created_by).maybeSingle();

  const boq = [...(estimate.boq as BoqItemWithLines[])].sort((a, b) => a.sort_order - b.sort_order);
  const numbers = storedQuoteNumbers(estimate);
  const vat = estimateVat(estimate);
  const totals = computeQuotation(
    boq.map((item) => ({ itemNo: item.item_no, scope: item.scope, quantity: item.quantity, unit: item.unit, directCents: storedBoqCents(item) })),
    numbers, vat,
  );
  // MM/DD/YY, like the Excel quotation.
  const date = new Date(estimate.submitted_at ?? Date.now()).toLocaleDateString("en-US", {
    timeZone: BUSINESS_TIME_ZONE, year: "2-digit", month: "2-digit", day: "2-digit",
  });

  const detailed = Boolean(request.nextUrl.searchParams.get("detailed"));
  const preparedBy = { name: author?.full_name ?? "", title: author?.job_title ?? null };
  const bytes = detailed
    ? await buildDetailedEstimatePdf({
        project: { name: project.name, location: project.location, client: project.client_name },
        date,
        items: detailedItems(boq, numbers),
        indirect: [
          { label: estimate.indirect1_label, pct: Number(estimate.indirect1_pct), applied: true },
          { label: estimate.indirect2_label, pct: Number(estimate.indirect2_pct), applied: true },
          { label: estimate.indirect3_label, pct: Number(estimate.indirect3_pct), applied: estimate.indirect3_applied },
        ],
        totals: {
          directCents: totals.directCents, indirectCents: totals.indirectCents, projectCents: totals.projectCents,
          discountCents: numbers.discountCents, vatCents: totals.vatCents, vatRate: vat.rate,
          grandCents: totals.grandCents, grandLabel: totals.grandLabel,
        },
        preparedBy,
      })
    : await buildQuotationPdf({
        project: { name: project.name, location: project.location, client: project.client_name },
        date,
        rows: totals.rows,
        projectCents: totals.projectCents,
        discountCents: numbers.discountCents,
        vatCents: totals.vatCents,
        vatRate: vat.rate,
        grandCents: totals.grandCents,
        grandLabel: totals.grandLabel,
        exclusions: estimate.exclusions,
        terms: estimate.terms,
        preparedBy,
      });
  // "BOQ - <project>.pdf" / "DE - <project>.pdf", the same name as the PDF title the browser tab shows.
  const fileName = `${detailed ? "DE" : "BOQ"} - ${project.name}`.replace(/[^\w .-]+/g, "").slice(0, 100);
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      // ?download=1 saves the file straight away; otherwise it opens in the browser's viewer (D-077).
      "Content-Disposition": `${request.nextUrl.searchParams.get("download") ? "attachment" : "inline"}; filename="${fileName}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
