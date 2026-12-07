import { Fragment } from "react";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatPeso, formatPesoValue, formatQuantity } from "@/lib/money";
import { boqUnitCostCents, categoryLabel, groupByLocation, storedBoqCents } from "@/features/estimates/utils/estimateLines";
import type { BoqItemWithLines } from "@/types/app";

/** BOQ items with their detailed lines (read-only). */
export function EstimateLinesTable({ boq, total }: { boq: BoqItemWithLines[]; total: number | string }) {
  return (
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
          {boq.map((item) => {
            const totalCents = storedBoqCents(item);
            const unitCents = boqUnitCostCents(totalCents, item.quantity);
            return (
              <Fragment key={item.id}>
                <TableRow className="bg-brand-soft font-medium text-secondary-foreground hover:bg-brand-soft">
                  <TableCell>{item.item_no}</TableCell>
                  <TableCell>{item.scope}</TableCell>
                  <TableCell />
                  <TableCell className="text-right tabular-nums">{formatQuantity(item.quantity)}</TableCell>
                  <TableCell>{item.unit}</TableCell>
                  <TableCell className="text-right tabular-nums">{unitCents === null ? "—" : formatPeso(unitCents)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatPeso(totalCents)}</TableCell>
                </TableRow>
                {groupByLocation(item.lines).map((group, _, groups) => (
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
                ))}
              </Fragment>
            );
          })}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell colSpan={6}>Estimate total (cost)</TableCell>
            <TableCell className="text-right tabular-nums">{formatPesoValue(total)}</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </div>
  );
}
