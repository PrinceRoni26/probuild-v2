"use client";

import { useLayoutEffect, useRef, type ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * Wraps a wide table so that on phones (below 640px) each row shows as a card: one value per line with its column
 * name on the left (D-117). From 640px up the table is unchanged. The column names are copied from the table's
 * header cells after every render; the layout rules live with the app shell (`.phone-cards`, shellLayout.ts).
 */
export function PhoneCards({ className, children, ...props }: ComponentProps<"div">) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    for (const table of ref.current?.querySelectorAll("table") ?? []) {
      const labels: string[] = [];
      for (const th of table.querySelectorAll("thead tr:last-child > th, thead tr:last-child > td")) {
        const span = Number(th.getAttribute("colspan") ?? 1);
        const text = (th.textContent ?? "").trim();
        for (let i = 0; i < span; i += 1) labels.push(i === 0 ? text : "");
      }
      for (const row of table.querySelectorAll("tbody > tr, tfoot > tr")) {
        let column = 0;
        for (const cell of Array.from(row.children)) {
          if (!cell.hasAttribute("data-label")) cell.setAttribute("data-label", labels[column] ?? "");
          column += Number(cell.getAttribute("colspan") ?? 1);
        }
      }
    }
  });
  return <div ref={ref} className={cn("phone-cards", className)} {...props}>{children}</div>;
}
