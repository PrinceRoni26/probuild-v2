import { formatDate } from "@/lib/dates";

/** "12 Jan 2027 – 3 Mar 2027", one side with "Starts"/"Ends", or "No dates yet": dates are optional (D-128). */
export function projectDates(start: string | null, end: string | null) {
  if (start && end) return `${formatDate(start)} – ${formatDate(end)}`;
  if (start) return `Starts ${formatDate(start)}`;
  return end ? `Ends ${formatDate(end)}` : "No dates yet";
}
