import { Fragment } from "react";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Notice, Stat } from "@/components/app/PageHeader";
import { formatPeso, formatQuantity } from "@/lib/money";
import { buildCostSummary, type CostLine } from "@/features/costs/utils/costSummary";
import type { ProjectWorkspace } from "@/features/projects/server/getProjectWorkspace";

function groupByBoq(lines: CostLine[]) {
  const groups: { label: string; lines: CostLine[] }[] = [];
  for (const line of lines) {
    const label = line.boqLabel ?? "Outside the estimate";
    let group = groups.find((entry) => entry.label === label);
    if (!group) groups.push((group = { label, lines: [] }));
    group.lines.push(line);
  }
  return groups;
}

export function CostsTab({ workspace }: { workspace: ProjectWorkspace }) {
  const summary = buildCostSummary(workspace.project, workspace.approvedEstimate, workspace.purchases);
  const spent = summary.committedCents + summary.actualCents;
  const overBaseline = summary.baselineCents > 0 && spent > summary.baselineCents;

  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-5">
        <Stat label="Budget ceiling" value={formatPeso(summary.ceilingCents)} />
        <Stat label="Approved estimate" value={formatPeso(summary.baselineCents)} />
        <Stat label="Pending" value={formatPeso(summary.pendingCents)} hint="Awaiting approval or not yet ordered (estimated)" />
        <Stat label="Committed" value={formatPeso(summary.committedCents)} hint="Approved orders not yet delivered" />
        <Stat label="Actual" value={formatPeso(summary.actualCents)} hint="Delivered to site" />
      </div>
      <Notice tone={summary.remainingCents < 0 ? "danger" : overBaseline ? "warning" : "info"}>
        Remaining under the ceiling after committed and actual costs: <strong>{formatPeso(summary.remainingCents)}</strong>
        {overBaseline ? " · Committed and actual costs are above the approved estimate." : ""}
      </Notice>
      <p className="text-xs text-muted-foreground">
        Purchasing covers materials and equipment. Labor and subcontract lines show their planned amounts only until expenses are added.
      </p>
      <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Estimate line</TableHead>
              <TableHead className="text-right">Planned qty</TableHead>
              <TableHead className="text-right">Requested</TableHead>
              <TableHead className="text-right">Received</TableHead>
              <TableHead className="text-right">Planned</TableHead>
              <TableHead className="text-right">Pending</TableHead>
              <TableHead className="text-right">Committed</TableHead>
              <TableHead className="text-right">Actual</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {groupByBoq(summary.lines).map((group) => (
              <Fragment key={group.label}>
                <TableRow className="bg-brand-soft hover:bg-brand-soft">
                  <TableCell colSpan={8} className="font-medium">{group.label}</TableCell>
                </TableRow>
                {group.lines.map((line) => {
                  const over = line.plannedQuantity !== null && line.committedCents + line.actualCents > line.plannedCents;
                  return (
                    <TableRow key={line.key}>
                      <TableCell>{line.label}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {line.plannedQuantity === null ? "—" : `${formatQuantity(line.plannedQuantity)} ${line.unit ?? ""}`}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatQuantity(line.requestedQuantity)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatQuantity(line.receivedQuantity)}</TableCell>
                      <TableCell className="text-right tabular-nums">{line.plannedQuantity === null ? "—" : formatPeso(line.plannedCents)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatPeso(line.pendingCents)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatPeso(line.committedCents)}</TableCell>
                      <TableCell className={`text-right tabular-nums ${over ? "font-semibold text-danger" : ""}`}>{formatPeso(line.actualCents)}</TableCell>
                    </TableRow>
                  );
                })}
              </Fragment>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell colSpan={4}>Total</TableCell>
              <TableCell className="text-right tabular-nums">{formatPeso(summary.baselineCents)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatPeso(summary.pendingCents)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatPeso(summary.committedCents)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatPeso(summary.actualCents)}</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </div>
    </div>
  );
}
