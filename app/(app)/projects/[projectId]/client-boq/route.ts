import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { ESTIMATOR_ROLES } from "@/lib/auth/routeAccess";
import { createClient } from "@/lib/supabase/server";
import { downloadPrivateFile } from "@/lib/supabase/storage";
import { storedBoqCents } from "@/features/estimates/utils/estimateLines";
import { estimateVat, storedQuoteNumbers } from "@/features/estimates/utils/quotation";
import { clientExportData } from "@/features/estimates/utils/clientBoq/exportData";
import { buildClientWorkbook } from "@/features/estimates/server/clientBoqExcel";
import { buildClientBoqPdf } from "@/features/estimates/server/clientBoqPdf";
import type { ClientLayout } from "@/features/estimates/utils/clientBoq/types";
import type { BoqItemWithLines } from "@/types/app";

const ALLOWED = new Set<string>(["ceo", ...ESTIMATOR_ROLES]);
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/**
 * GET /projects/[projectId]/client-boq?estimate=<id>&clientFormat=<id>&format=xlsx|pdf[&details=[…]] — the
 * estimate's BOQ printed in a saved client format (D-150). CEO and estimators; reads go through RLS. Drafts are
 * marked in the file name only (no watermark, D-075).
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ projectId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/auth/login", request.url));
  if (!ALLOWED.has(session.profile.role)) return new NextResponse("You are not allowed to do this.", { status: 403 });

  const { projectId } = await params;
  const search = request.nextUrl.searchParams;
  const estimateId = search.get("estimate") ?? "";
  const format = search.get("format") === "pdf" ? "pdf" : "xlsx";
  if (!/^[0-9a-f-]{36}$/i.test(projectId) || !/^[0-9a-f-]{36}$/i.test(estimateId)) {
    return new NextResponse("Estimate not found.", { status: 404 });
  }

  const supabase = await createClient();
  const [{ data: project }, { data: estimate }] = await Promise.all([
    supabase.from("projects").select("name").eq("id", projectId).maybeSingle(),
    supabase.from("estimates").select("*, boq:estimate_boq_items(*, lines:estimate_items(*))")
      .eq("id", estimateId).eq("project_id", projectId).maybeSingle(),
  ]);
  if (!project || !estimate) return new NextResponse("Estimate not found.", { status: 404 });
  // The saved format, read through RLS before Storage is asked for its file.
  const formatId = search.get("clientFormat") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(formatId)) return new NextResponse("Choose a client format.", { status: 404 });
  const { data: file } = await supabase.from("client_formats")
    .select("storage_path, name, layout").eq("id", formatId).eq("is_active", true).maybeSingle();
  if (!file) return new NextResponse("This client format was deleted. Choose another one.", { status: 404 });

  const saved = file.layout as unknown as ClientLayout;
  // The "Subject: …", "Location: …" values typed for this estimate, in the format's order.
  let typed: unknown = [];
  try { typed = JSON.parse(search.get("details") ?? "[]"); } catch { typed = []; }
  const values = Array.isArray(typed) ? typed : [];
  const layout: ClientLayout = {
    ...saved,
    details: (saved.details ?? []).map((detail, i) => (typeof values[i] === "string" ? { ...detail, value: String(values[i]).slice(0, 300) } : detail)),
  };
  // "Prepared by": the estimator, as on the BOQ PDF.
  const { data: author } = await supabase.from("profiles").select("full_name, job_title").eq("id", estimate.created_by).maybeSingle();
  const boq = [...(estimate.boq as BoqItemWithLines[])].sort((a, b) => a.sort_order - b.sort_order);
  const exported = clientExportData(
    boq.map((item) => ({
      itemNo: item.item_no, scope: item.scope, quantity: item.quantity, unit: item.unit, directCents: storedBoqCents(item),
      lines: [...item.lines].sort((a, b) => a.sort_order - b.sort_order)
        .map((line) => ({ description: line.description, quantity: line.quantity, unit: line.unit })),
    })),
    storedQuoteNumbers(estimate), estimateVat(estimate),
  );
  const data = { ...exported, preparedBy: author?.full_name ? { name: author.full_name, title: author.job_title } : null };

  let body: Buffer | Uint8Array;
  try {
    const filled = await buildClientWorkbook(await downloadPrivateFile("estimate-files", file.storage_path), layout, data);
    body = format === "pdf"
      ? await buildClientBoqPdf(filled.buffer, layout, { title: project.name })
      : filled.buffer;
  } catch (error) {
    console.error("Client format export failed", error);
    return new NextResponse("The BOQ could not be put in the client's format. Try again, or upload the format again.", { status: 500 });
  }

  const base = file.name;
  const draft = estimate.status === "approved" ? "" : " - DRAFT";
  const fileName = `${base} - ${project.name}${draft}`.replace(/[^\w .-]+/g, "").slice(0, 120);
  return new NextResponse(Buffer.from(body), {
    headers: {
      "Content-Type": format === "pdf" ? "application/pdf" : XLSX,
      // The Excel always downloads; the PDF opens in the browser unless ?download=1 (D-077).
      "Content-Disposition": `${format === "xlsx" || search.get("download") ? "attachment" : "inline"}; filename="${fileName}.${format}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
