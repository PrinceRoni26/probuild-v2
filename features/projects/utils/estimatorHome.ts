import type { BadgeTone } from "@/components/app/StatusBadge";
import { toCents, type Cents } from "@/lib/money";
import type { ProjectListItem } from "@/features/projects/server/getProjects";
import type { EstimateStatus } from "@/types/app";

/** The estimator's home page (D-071): what to fix, finish or start, then every estimate as a card. */

export type EstimatorStage = "returned" | "draft" | "not_started" | "submitted" | "approved" | "running";

export type EstimatorOpenEstimate = {
  project_id: string; status: EstimateStatus; total: number; submitted_at: string | null; return_reason: string | null; updated_at: string;
};

export type EstimatorCard = {
  id: string; name: string; location: string; client: string | null;
  stage: EstimatorStage; estimateCents: Cents | null;
  returnReason: string | null; date: string | null; href: string;
  /** A tutorial practice project (D-139): shown with a badge, left out of "Your move" and the counts. */
  practice: boolean;
};

export const STAGE: Record<EstimatorStage, { label: string; tone: BadgeTone; action: string; step: number }> = {
  returned: { label: "Returned", tone: "danger", action: "Revise estimate", step: 0 },
  draft: { label: "Draft", tone: "neutral", action: "Continue estimate", step: 0 },
  not_started: { label: "Not started", tone: "warning", action: "Start estimate", step: 0 },
  submitted: { label: "With CEO", tone: "info", action: "View estimate", step: 1 },
  approved: { label: "Approved", tone: "success", action: "View estimate", step: 2 },
  running: { label: "Project running", tone: "success", action: "View estimate", step: 2 },
};

/** Order inside "Your move": fix returned ones first, then drafts, then ones not started. */
const MOVE_ORDER: EstimatorStage[] = ["returned", "draft", "not_started"];
const CARD_ORDER: EstimatorStage[] = ["returned", "draft", "not_started", "submitted", "approved", "running"];

export function buildEstimatorHome(input: {
  userId: string;
  projects: ProjectListItem[];
  openEstimates: EstimatorOpenEstimate[];
  approvedTotals: Map<string, Cents>;
}) {
  const { userId, projects, openEstimates, approvedTotals } = input;
  const mine = projects.filter((project) => project.estimate_engineer_id === userId && project.status !== "archived");

  const cards = mine.map((project): EstimatorCard => {
    const open = openEstimates.find((estimate) => estimate.project_id === project.id);
    const stage: EstimatorStage = project.status !== "planning"
      ? "running"
      : open?.status === "returned" ? "returned"
        : open?.status === "draft" ? "draft"
          : open?.status === "submitted" ? "submitted"
            : project.approved_estimate_id ? "approved" : "not_started";
    const estimateCents = open ? toCents(open.total) : approvedTotals.get(project.id) ?? null;
    return {
      id: project.id, name: project.name, location: project.location, client: project.client_name,
      stage, estimateCents,
      returnReason: open?.status === "returned" ? open.return_reason : null,
      date: open?.status === "submitted" ? open.submitted_at : open?.updated_at ?? null,
      href: `/projects/${project.id}?tab=estimate`,
      practice: project.is_practice,
    };
  }).sort((a, b) => CARD_ORDER.indexOf(a.stage) - CARD_ORDER.indexOf(b.stage) || a.name.localeCompare(b.name));

  const real = cards.filter((card) => !card.practice);
  const moves = MOVE_ORDER.map((stage) => ({ stage, cards: real.filter((card) => card.stage === stage) }))
    .filter((group) => group.cards.length > 0);
  const count = (...stages: EstimatorStage[]) => real.filter((card) => stages.includes(card.stage)).length;

  return {
    cards,
    moves,
    counts: {
      toDo: count("draft", "not_started"),
      returned: count("returned"),
      withCeo: count("submitted"),
      approved: count("approved", "running"),
    },
  };
}

export type EstimatorHomeData = ReturnType<typeof buildEstimatorHome>;
