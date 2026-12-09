"use client";

import { Fragment, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatPeso, formatPesoValue, formatQuantity } from "@/lib/money";
import { boqUnitCostCents, categoryLabel, groupByLocation, storedBoqCents } from "@/features/estimates/utils/estimateLines";
import { itemCost, type EstimateMoney } from "@/features/estimates/utils/quotation";
import type { BoqItemWithLines } from "@/types/app";
import { Pagination, usePagination } from "@/components/app/Pagination";
import { SearchField } from "@/components/app/ListControls";

/**
 * BOQ items with their detailed lines (read-only). Each BOQ row's amount and unit cost include
 * CP + OCM, as on the Excel's BOQ tab; the lines under it are direct costs (D-082).
 */
export function EstimateLinesTable({ boq, money }: { boq: BoqItemWithLines[]; money: EstimateMoney }) {
  // Search by scope or line; 5 BOQ items a page. Totals below are always the whole estimate (D-089).
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = boq.filter((item) => !needle || [item.scope, ...item.lines.map((line) => line.description)].join(" ").toLowerCase().includes(needle));
  const pages = usePagination(shown, { pageSize: 5, resetKey: needle });
  // BOQ items start folded, like the editor and the material plan (D-114); a search opens the ones that match.
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set());
  const isOpen = (itemId: string) => Boolean(needle) || openIds.has(itemId);
  const toggle = (itemId: string) => setOpenIds((current) => {
    const next = new Set(current);
    if (next.has(itemId)) next.delete(itemId); else next.add(itemId);
    return next;
  });
  const allOpen = pages.pageItems.length > 0 && pages.pageItems.every((item) => isOpen(item.id));
  return (
    <div className="grid gap-2">
    <div className="flex flex-wrap items-center gap-2">
      {boq.length > 5 ? <SearchField value={query} onChange={setQuery} placeholder="Scope or material" label="Search the estimate" /> : null}
      {!needle ? (
        <Button type="button" variant="ghost" size="sm" className="h-9" onClick={() => setOpenIds(allOpen ? new Set() : new Set(boq.map((item) => item.id)))}>
          {allOpen ? "Fold all" : "Open all"}
        </Button>
      ) : null}
    </div>
    <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-16">Item</TableHead>
            <TableHead>Description</TableHead>
            <TableHead>Type</TableHead>
            <TableHead className="text-right">Qty</TableHead>
            <TableHead>Unit</TableHead>
            <TableHead className="text-right">Unit cost</TableHead>
            <TableHead className="text-right">Amount</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {pages.pageItems.map((item) => {
            const totalCents = itemCost(storedBoqCents(item), money.numbers).totalCents;
            const unitCents = boqUnitCostCents(totalCents, item.quantity);
            return (
              <Fragment key={item.id}>
                <TableRow className="cursor-pointer bg-brand-soft font-medium text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--brand-soft),var(--foreground)_5%)]"
                  onClick={() => toggle(item.id)}>
                  <TableCell>
                    <button type="button" aria-expanded={isOpen(item.id)} onClick={(event) => { event.stopPropagation(); toggle(item.id); }}
                      className="inline-flex items-center gap-1 rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                      <ChevronRight aria-hidden className={cn("size-4 shrink-0 transition-transform duration-200", isOpen(item.id) && "rotate-90")} />
                      {item.item_no}
                      <span className="sr-only">{isOpen(item.id) ? `Fold ${item.scope}` : `Open ${item.scope}`}</span>
                    </button>
                  </TableCell>
                  <TableCell>{item.scope}<span className="ml-1.5 text-xs font-normal text-muted-foreground">· {item.lines.length} {item.lines.length === 1 ? "line" : "lines"}</span></TableCell>
                  <TableCell />
                  <TableCell className="text-right tabular-nums">{formatQuantity(item.quantity)}</TableCell>
                  <TableCell>{item.unit}</TableCell>
                  <TableCell className="text-right tabular-nums">{unitCents === null ? "—" : formatPeso(unitCents)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatPeso(totalCents)}</TableCell>
                </TableRow>
                {isOpen(item.id) ? groupByLocation(item.lines).map((group, _, groups) => (
                  <Fragment key={group.location || "none"}>
                  {groups.some((entry) => entry.location) ? (
                    <TableRow className="hover:bg-transparent">
                      <TableCell />
                      <TableCell colSpan={6} className="pl-6 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                        {group.location || "No location"}
                      </TableCell>
                    </TableRow>
                  ) : null}
                  {group.lines.map((line) => (
                  <TableRow key={line.id} className="text-muted-foreground">
                    <TableCell />
                    <TableCell className="pl-6">
                      <span className="text-foreground">{line.description}</span>
                      {line.category === "subcontract" ? (
                        <p className="text-xs">{line.subcontractor_name} · quote {line.quote_ref}</p>
                      ) : null}
                      {line.notes ? <p className="text-xs">{line.notes}</p> : null}
                    </TableCell>
                    <TableCell className="text-xs">{categoryLabel(line.category)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatQuantity(line.quantity)}</TableCell>
                    <TableCell className="text-xs">{line.unit}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatPesoValue(line.unit_cost)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatPesoValue(line.line_total)}</TableCell>
                  </TableRow>
                  ))}
                  </Fragment>
                )) : null}
              </Fragment>
            );
          })}
        </TableBody>
        <TableFooter>
          <TableRow className="font-normal">
            <TableCell colSpan={6}>Total direct cost (cost budget)</TableCell>
            <TableCell className="text-right tabular-nums">{formatPeso(money.directCents)}</TableCell>
          </TableRow>
          <TableRow className="font-normal">
            <TableCell colSpan={6}>Total indirect cost ({money.labels})</TableCell>
            <TableCell className="text-right tabular-nums">{formatPeso(money.indirectCents)}</TableCell>
          </TableRow>
          <TableRow>
            <TableCell colSpan={6}>Total project cost</TableCell>
            <TableCell className="text-right tabular-nums">{formatPeso(money.projectCents)}</TableCell>
          </TableRow>
          {money.discountCents ? (
            <TableRow className="font-normal">
              <TableCell colSpan={6}>Discount</TableCell>
              <TableCell className="text-right tabular-nums">−{formatPeso(money.discountCents)}</TableCell>
            </TableRow>
          ) : null}
          <TableRow>
            <TableCell colSpan={6}>{money.grandLabel} · contract price</TableCell>
            <TableCell className="text-right tabular-nums">{formatPeso(money.contractCents)}</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </div>
    <Pagination {...pages} label="BOQ items" />
    </div>
  );
}
