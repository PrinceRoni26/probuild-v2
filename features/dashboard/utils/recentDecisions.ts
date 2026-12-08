import type { Cents } from "@/lib/money";

/** One decision the CEO already made, shown under "Recently decided" (D-053). */
export type DecidedItem = {
  key: string;
  kind: "estimate" | "request" | "price" | "expense";
  decision: "approved" | "returned";
  title: string;
  project: string;
  href: string;
  /** When it was decided (ISO time). */
  at: string;
  /** How long ago, worked out on the server, e.g. "2 h" (D-084). */
  agoText: string;
  amountCents: Cents | null;
  /** The return reason, when returned. */
  reason: string | null;
};
