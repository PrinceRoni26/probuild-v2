/**
 * Common formulas to start from (D-137). Picking one fills the inputs and the formula; the
 * estimator edits them before saving (factors such as 12.5 CHB per sqm or 9 bags per cu.m are
 * typical values, not rules). Lengths in metres and areas in sqm unless the input name says otherwise.
 */
export type FormulaTemplate = {
  key: string;
  group: string;
  name: string;
  inputs: string[];
  expression: string;
  /** One line under the picker: what the result is and what to check. */
  note: string;
  /** Words in a catalog item's name that make this template a suggestion for it. */
  keywords: string[];
};

export const FORMULA_TEMPLATES: FormulaTemplate[] = [
  // Tiles and finishes
  { key: "tiles", group: "Tiles and finishes", name: "Tiles from floor or wall area",
    inputs: ["area", "tile_length_cm", "tile_width_cm", "waste"],
    expression: "ceil(area / ((tile_length_cm / 100) * (tile_width_cm / 100)) * (1 + waste / 100))",
    note: "Pieces. E.g. area 100, tile 60 × 60, waste 5 → 292.", keywords: ["tile", "tiles", "granite", "marble"] },
  { key: "tiles-box", group: "Tiles and finishes", name: "Tile boxes from area",
    inputs: ["area", "sqm_per_box", "waste"],
    expression: "ceil(area * (1 + waste / 100) / sqm_per_box)",
    note: "Boxes. sqm_per_box is printed on the box (e.g. 1.44 for 4 pcs of 60 × 60).", keywords: ["tile", "tiles", "box"] },
  { key: "adhesive", group: "Tiles and finishes", name: "Tile adhesive bags",
    inputs: ["area", "sqm_per_bag"],
    expression: "ceil(area / sqm_per_bag)",
    note: "Bags. Check the coverage per bag on the product.", keywords: ["adhesive", "thinset", "tile bond"] },
  { key: "grout", group: "Tiles and finishes", name: "Tile grout bags",
    inputs: ["area", "sqm_per_bag"],
    expression: "ceil(area / sqm_per_bag)",
    note: "Bags. Coverage depends on tile size and joint width.", keywords: ["grout"] },
  { key: "paint", group: "Tiles and finishes", name: "Paint",
    inputs: ["area", "coats", "sqm_per_gallon"],
    expression: "ceil(area * coats / sqm_per_gallon)",
    note: "Gallons (or litres, if the coverage is per litre).", keywords: ["paint", "primer", "enamel", "latex", "flat wall"] },
  { key: "skimcoat", group: "Tiles and finishes", name: "Skim coat / putty bags",
    inputs: ["area", "sqm_per_bag"],
    expression: "ceil(area / sqm_per_bag)",
    note: "Bags.", keywords: ["skim", "putty"] },
  { key: "waterproofing", group: "Tiles and finishes", name: "Waterproofing",
    inputs: ["area", "coats", "sqm_per_unit"],
    expression: "ceil(area * coats / sqm_per_unit)",
    note: "Pails, gallons or litres, matching the coverage you enter.", keywords: ["waterproof", "sealant", "membrane", "elastomeric"] },

  // Masonry and concrete
  { key: "chb", group: "Masonry and concrete", name: "CHB from wall area",
    inputs: ["length", "height", "openings", "waste"],
    expression: "ceil((length * height - openings) * 12.5 * (1 + waste / 100))",
    note: "Pieces. 12.5 CHB per sqm; openings = area of doors and windows in sqm.", keywords: ["chb", "hollow block", "block"] },
  { key: "concrete-volume", group: "Masonry and concrete", name: "Concrete volume",
    inputs: ["length", "width", "thickness", "count"],
    expression: "length * width * thickness * count",
    note: "Cu.m. Use for slabs, footings, beams and columns (count = how many alike).", keywords: ["concrete", "ready mix", "readymix"] },
  { key: "cement-concrete", group: "Masonry and concrete", name: "Cement bags for concrete",
    inputs: ["volume", "bags_per_cum", "waste"],
    expression: "ceil(volume * bags_per_cum * (1 + waste / 100))",
    note: "Bags (40 kg). bags_per_cum depends on the mix class; enter your standard.", keywords: ["cement", "portland"] },
  { key: "aggregate", group: "Masonry and concrete", name: "Sand or gravel for concrete",
    inputs: ["volume", "cum_per_cum", "waste"],
    expression: "round(volume * cum_per_cum * (1 + waste / 100), 2)",
    note: "Cu.m. cum_per_cum depends on the mix class; enter your standard.", keywords: ["sand", "gravel", "aggregate"] },
  { key: "mortar-cement", group: "Masonry and concrete", name: "Cement bags per sqm of wall or plaster",
    inputs: ["area", "bags_per_sqm", "waste"],
    expression: "ceil(area * bags_per_sqm * (1 + waste / 100))",
    note: "Bags. bags_per_sqm from your standard for CHB laying or plastering.", keywords: ["cement", "mortar", "plaster"] },

  // Steel, framing and boards
  { key: "rebar-pcs", group: "Steel, framing and boards", name: "Rebar pieces by spacing",
    inputs: ["length", "spacing"],
    expression: "ceil(length / spacing) + 1",
    note: "Pieces along a run (spacing in metres).", keywords: ["rebar", "deformed bar", "bar", "rsb"] },
  { key: "rebar-bars", group: "Steel, framing and boards", name: "Commercial bars from total length",
    inputs: ["total_length", "bar_length", "waste"],
    expression: "ceil(total_length / bar_length * (1 + waste / 100))",
    note: "Bars. bar_length is usually 6, 7.5, 9 or 12 m.", keywords: ["rebar", "bar", "rsb", "steel"] },
  { key: "pieces-by-run", group: "Steel, framing and boards", name: "Pieces from a total run (furring, studs, pipes)",
    inputs: ["total_length", "piece_length", "waste"],
    expression: "ceil(total_length / piece_length * (1 + waste / 100))",
    note: "Pieces. E.g. metal furring 5 m long, PVC pipe 3 m long.", keywords: ["furring", "stud", "track", "pipe", "angle", "channel", "conduit"] },
  { key: "boards", group: "Steel, framing and boards", name: "Boards from area (gypsum, plywood, fiber cement)",
    inputs: ["area", "board_width", "board_length", "waste"],
    expression: "ceil(area / (board_width * board_length) * (1 + waste / 100))",
    note: "Pieces. A 4 × 8 ft board is 1.22 × 2.44 m.", keywords: ["gypsum", "plywood", "board", "hardiflex", "fiber cement", "ficem"] },
  { key: "roofing", group: "Steel, framing and boards", name: "Roofing sheets",
    inputs: ["roof_area", "effective_width", "sheet_length", "waste"],
    expression: "ceil(roof_area / (effective_width * sheet_length) * (1 + waste / 100))",
    note: "Sheets. effective_width is the covered width after the overlap.", keywords: ["roof", "roofing", "longspan", "corrugated", "ga "] },
  { key: "lumber", group: "Steel, framing and boards", name: "Lumber in board feet",
    inputs: ["pieces", "thickness_in", "width_in", "length_ft"],
    expression: "pieces * thickness_in * width_in * length_ft / 12",
    note: "Board feet.", keywords: ["lumber", "coco", "wood", "board feet", "bd.ft"] },

  // Labor, equipment and general
  { key: "man-days", group: "Labor, equipment and general", name: "Man-days",
    inputs: ["days", "workers"],
    expression: "days * workers",
    note: "Days of work for a crew, e.g. 15 days × 3 workers = 45.", keywords: ["labor", "laborer", "mason", "carpenter", "skilled", "helper", "painter", "welder", "tile setter", "foreman"] },
  { key: "productivity", group: "Labor, equipment and general", name: "Man-days from output per day",
    inputs: ["quantity", "output_per_day"],
    expression: "ceil(quantity / output_per_day)",
    note: "Days. E.g. 100 sqm of tiling at 10 sqm a day = 10.", keywords: ["labor", "skilled", "mason", "tile setter", "painter"] },
  { key: "equipment-days", group: "Labor, equipment and general", name: "Equipment rental days",
    inputs: ["days", "units"],
    expression: "days * units",
    note: "Unit-days.", keywords: ["rental", "equipment", "scaffold", "mixer", "cutter", "vibrator", "compactor"] },
  { key: "area", group: "Labor, equipment and general", name: "Area from length × width",
    inputs: ["length", "width", "count"],
    expression: "length * width * count",
    note: "Sqm.", keywords: [] },
  { key: "factor", group: "Labor, equipment and general", name: "Quantity × factor + waste",
    inputs: ["quantity", "factor", "waste"],
    expression: "quantity * factor * (1 + waste / 100)",
    note: "Any material priced per unit of something else.", keywords: [] },
];

/** Templates whose keywords appear in the item's name: shown first as "Suggested". */
export function suggestedTemplates(itemName: string) {
  const name = ` ${itemName.toLowerCase()} `;
  return FORMULA_TEMPLATES.filter((template) => template.keywords.some((word) => name.includes(word)));
}
