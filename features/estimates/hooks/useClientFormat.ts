"use client";

import { useMemo, useState } from "react";
import { readClientBoqAction } from "@/actions/clientBoq";
import { detectHeader, guessColumns, isCompleteColumns } from "@/features/estimates/utils/clientBoq/detect";
import { analyzeLayout } from "@/features/estimates/utils/clientBoq/layout";
import type { ColumnMap, Grid } from "@/features/estimates/utils/clientBoq/types";

export type { DetailProject as FormatProject } from "@/features/estimates/utils/clientBoq/layout";

/**
 * "Upload new format" (D-150): read the client's workbook, find its header row and columns, work out
 * which rows are kept and which are replaced, and name the format.
 */
export function useClientFormat() {
  const [file, setFile] = useState<File | null>(null);
  const [sheets, setSheets] = useState<string[]>([]);
  const [grid, setGrid] = useState<Grid | null>(null);
  const [headerRow, setHeaderRow] = useState(1);
  const [columns, setColumns] = useState<Partial<ColumnMap>>({});
  const [name, setName] = useState("");
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const layout = useMemo(() => {
    if (!grid || !isCompleteColumns(columns)) return null;
    return analyzeLayout(grid, headerRow, { ...columns, total: columns.total ?? null });
  }, [grid, headerRow, columns]);

  async function read(nextFile: File, sheet?: string) {
    setReading(true);
    setError(null);
    const form = new FormData();
    form.set("file", nextFile);
    if (sheet) form.set("sheet", sheet);
    const result = await readClientBoqAction(form);
    setReading(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const header = detectHeader(result.data.grid) ?? 1;
    setFile(nextFile);
    setSheets(result.data.sheets);
    setGrid(result.data.grid);
    setHeaderRow(header);
    setColumns(guessColumns(result.data.grid, header));
    setName((current) => current || nextFile.name.replace(/\.xlsx$/i, "").replace(/[-_]+/g, " ").trim().slice(0, 120));
  }

  /** Changing the header row guesses the columns again from that row. */
  function changeHeaderRow(row: number) {
    setHeaderRow(row);
    if (grid) setColumns(guessColumns(grid, row));
  }

  function reset() {
    setFile(null);
    setGrid(null);
    setSheets([]);
    setName("");
    setError(null);
  }

  const problem = !grid ? null
    : !isCompleteColumns(columns) ? "Choose the Item no., Description, Quantity, Unit and Unit cost columns."
    : !layout ? "No items found under that row. Check the row with the headings."
    : null;

  return { file, sheets, grid, headerRow, changeHeaderRow, columns, setColumns, layout, name, setName, reading, error, read, reset, problem };
}

export type ClientFormatState = ReturnType<typeof useClientFormat>;
