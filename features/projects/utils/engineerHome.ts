import type { BadgeTone } from "@/components/app/StatusBadge";
import { formatDate } from "@/lib/dates";
import { formatPeso, formatQuantity, toCents, type Cents } from "@/lib/money";
import { requestCostBuckets } from "@/features/costs/utils/costSummary";
import { outstandingOnOrder, requestQuantities } from "@/features/purchasing/utils/purchaseStatus";
import type { ProjectListItem } from "@/features/projects/server/getProjects";
import type { EstimateStatus, OrderWithDeliveries, RequestWithOrders } from "@/types/app";
import type { SiteRequestWithLines } from "@/features/site-requests/types";

/** The engineer's landing page: site work first (deliveries, returned requests, updates), then what others are doing. */

export type Move =
  | { kind: "delivery"; key: string; title: string; sub: string; late: string | null; order: OrderWithDeliveries; request: RequestWithOrders; projectName: string }
  | { kind: "link"; icon: "returned" | "progress" | "site"; key: string; title: string; sub: string; late: string | null; href: string; label: string };

export type WaitingItem = { key: string; title: string; status: { label: string; tone: BadgeTone }; sub: string };

export type SiteCard = {
  kind: "site"; id: string; name: string; location: string; role: string; status: ProjectListItem["status"];
  progress: number | null; spent: number | null; openPurchases: number; toRecord: number; ends: string;
};
export type EstimateCard = {
  kind: "estimate"; id: string; name: string; location: string; role: string; status: ProjectListItem["status"];
  step: number; text: string;
};

export type OpenEstimate = { project_id: string; status: EstimateStatus; total: number; submitted_at: string | null; return_reason: string | null };

const days = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / 86_400_000);
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function ago(iso: string, now: number) {
  const hours = Math.round((now - Date.parse(iso)) / 3_600_000);
  return hours < 24 ? `${Math.max(1, hours)} h ago` : `${plural(Math.round(hours / 24), "day")} ago`;
}

export function buildEngineerHome(input: {
  userId: string;
  today: string;
  now: number;
  projects: ProjectListItem[];
  requests: RequestWithOrders[];
  baselines: Map<string, Cents>;
  openEstimates: OpenEstimate[];
  lastUpdate: Map<string, { date: string; percent: number }>;
  siteRequests?: SiteRequestWithLines[];
}) {
  const { userId, today, now, projects, requests, baselines, openEstimates, lastUpdate, siteRequests = [] } = input;
  const site = projects.filter((p) => p.site_engineer_id === userId && ["active", "on_hold"].includes(p.status));
  const siteIds = new Set(site.map((p) => p.id));
  const name = (id: string) => projects.find((p) => p.id === id)?.name ?? "Project";
  const mine = requests.filter((r) => siteIds.has(r.project_id));
  const moves: Move[] = [];
  const waiting: WaitingItem[] = [];

  for (const site of siteRequests) {
    const open = site.lines.filter((line) => line.status === "open");
    if (open.length === 0) continue;
    const late = days(site.needed_by, today);
    moves.push({
      kind: "link", icon: "site", key: `s-${site.id}`, href: `/projects/${site.project_id}?tab=purchases`, label: "Check request",
      title: `Site request from ${site.requester_name} · ${plural(open.length, "item")}`,
      sub: `${name(site.project_id)} · #${site.request_no} · needed ${formatDate(site.needed_by)} · ${open.map((line) => line.item_name).slice(0, 3).join(", ")}${open.length > 3 ? "…" : ""}`,
      late: late > 0 ? `needed ${plural(late, "day")} ago` : null,
    });
  }

  for (const request of mine) {
    for (const order of request.orders.filter((o) => o.status === "paid" && outstandingOnOrder(o) > 0)) {
      const late = days(request.needed_by, today);
      moves.push({
        kind: "delivery", key: `d-${order.id}`, order, request, projectName: name(request.project_id),
        title: `Record delivery · ${request.item_name}`,
        sub: `${name(request.project_id)} · Order #${order.order_no} · ${formatQuantity(outstandingOnOrder(order))} of ${formatQuantity(order.quantity)} ${request.unit} still to arrive`,
        late: late > 0 ? `needed ${plural(late, "day")} ago` : null,
      });
    }
    if (request.status === "returned") {
      moves.push({
        kind: "link", icon: "returned", key: `r-${request.id}`, href: `/projects/${request.project_id}?tab=purchases`, label: "Revise request",
        title: `${request.return_reason ? "Fix returned" : "Finish withdrawn"} request · ${request.item_name} (#${request.request_no})`,
        sub: request.return_reason ? `${name(request.project_id)} · CEO: “${request.return_reason}”` : `${name(request.project_id)} · You withdrew it — edit and resend, or cancel it`, late: null,
      });
    }
    const status = (label: string, tone: BadgeTone = "muted") => ({ label, tone });
    if (request.status === "submitted") {
      waiting.push({ key: `w-${request.id}`, title: `${request.item_name} · #${request.request_no}`, status: status("With CEO"),
        sub: `Request sent ${ago(request.updated_at, now)}${request.above_estimate ? " · above estimate" : ""}` });
    }
    for (const order of request.orders) {
      if (order.status === "price_pending") waiting.push({ key: `w-${order.id}`, title: `${request.item_name} · order #${order.order_no}`, status: status("Price with CEO"), sub: `Needed ${formatDate(request.needed_by)}` });
      if (order.status === "ready_to_pay") waiting.push({ key: `w-${order.id}`, title: `${request.item_name} · order #${order.order_no}`, status: status("Purchaser paying", "info"), sub: `Needed ${formatDate(request.needed_by)} · you record it when it arrives` });
    }
    if (request.status === "approved" && request.orders.every((o) => o.status === "cancelled") && requestQuantities(request).balance > 0) {
      waiting.push({ key: `w-o-${request.id}`, title: `${request.item_name} · #${request.request_no}`, status: status("Purchaser ordering", "info"), sub: `Approved · needed ${formatDate(request.needed_by)}` });
    }
  }

  for (const project of site.filter((p) => p.status === "active")) {
    const last = lastUpdate.get(project.id);
    const since = last ? days(last.date, today) : null;
    if (since === null || since >= 7) {
      moves.push({
        kind: "link", icon: "progress", key: `p-${project.id}`, href: `/projects/${project.id}?tab=progress`, label: "Post update",
        title: `Post a progress update · ${project.name}`,
        sub: last ? `Last update ${formatDate(last.date)} (${plural(since!, "day")} ago) at ${last.percent}%` : "No progress posted yet", late: null,
      });
    }
  }

  const estimating = projects.filter((p) => p.estimate_engineer_id === userId && p.status === "planning");
  for (const project of estimating) {
    const open = openEstimates.find((e) => e.project_id === project.id);
    if (open?.status === "returned") {
      moves.push({ kind: "link", icon: "returned", key: `e-${project.id}`, href: `/projects/${project.id}?tab=estimate`, label: "Revise estimate",
        title: `Fix returned estimate · ${project.name}`, sub: `CEO: “${open.return_reason ?? "see the estimate"}”`, late: null });
    }
    if (open?.status === "submitted") {
      waiting.push({ key: `w-e-${project.id}`, title: `Estimate · ${project.name}`, status: { label: "With CEO", tone: "muted" }, sub: `${formatPeso(toCents(open.total))} submitted ${open.submitted_at ? formatDate(open.submitted_at.slice(0, 10)) : ""}` });
    }
  }

  moves.sort((a, b) => (a.kind === "delivery" ? 0 : 1) - (b.kind === "delivery" ? 0 : 1));

  const cards: (SiteCard | EstimateCard)[] = [
    ...site.map((project): SiteCard => {
      const own = requests.filter((r) => r.project_id === project.id);
      const baseline = baselines.get(project.id);
      const actual = own.reduce((sum, r) => sum + requestCostBuckets(r).actualCents, 0);
      return {
        kind: "site", id: project.id, name: project.name, location: project.location, role: "site engineer", status: project.status,
        progress: project.latestProgress === null ? null : Math.round(project.latestProgress),
        spent: baseline ? Math.round((actual / baseline) * 100) : null,
        openPurchases: own.filter((r) => r.status === "submitted" || r.status === "approved" || r.status === "returned").length,
        toRecord: own.flatMap((r) => r.orders).filter((o) => o.status === "paid" && outstandingOnOrder(o) > 0).length,
        ends: formatDate(project.end_date),
      };
    }),
    ...estimating.map((project): EstimateCard => {
      const open = openEstimates.find((e) => e.project_id === project.id);
      const step = !open || open.status === "draft" || open.status === "returned" ? 0 : open.status === "submitted" ? 1 : 2;
      const text = open?.status === "submitted"
        ? `${formatPeso(toCents(open.total))} submitted${open.submitted_at ? ` ${formatDate(open.submitted_at.slice(0, 10))}` : ""}. Nothing for you until the CEO decides.`
        : open?.status === "returned" ? "Returned by the CEO. Revise and resubmit." : project.approved_estimate_id ? "Approved. Waiting for the CEO to activate the project." : "Prepare the cost estimate and submit it to the CEO.";
      return { kind: "estimate", id: project.id, name: project.name, location: project.location, role: "estimate engineer", status: project.status, step: project.approved_estimate_id ? 2 : step, text };
    }),
  ];

  return { moves, waiting, cards };
}
