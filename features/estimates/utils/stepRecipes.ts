/**
 * Ready step recipes for the notepad's Steps tab (D-149), following the measure → area or volume →
 * × factor → + allowance method of common Philippine estimating references (e.g. Fajardo,
 * Simplified Construction Estimate). Picking one fills the steps; the estimator changes anything.
 *
 * Factors that come from a reference table or the company's standard (bags of cement per cu.m for a
 * mix class, coverage per gallon, …) are "Ask for a value" steps, so each estimator types the number
 * he uses. Only the widely known 12.5 CHB per sqm is written into a step. Lengths in metres.
 */
export type RecipeStep =
  | { kind: "ask"; name: string; unit: string }
  | { kind: "calc"; name: string; expression: string };

export type StepRecipeTemplate = {
  key: string;
  group: string;
  name: string;
  /** What the last step gives, and what to check. */
  note: string;
  /** Words in a material's name that make this recipe a suggestion for it. */
  keywords: string[];
  steps: RecipeStep[];
};

const ask = (name: string, unit: string): RecipeStep => ({ kind: "ask", name, unit });
const calc = (name: string, expression: string): RecipeStep => ({ kind: "calc", name, expression });

const volume = [ask("Length", "m"), ask("Width", "m"), ask("Thickness", "m"), ask("How many", "pcs"),
  calc("volume", "Length × Width × Thickness × How many")];
const wall = [ask("Length", "m"), ask("Height", "m"), ask("Openings", "sqm"), calc("wall area", "Length × Height − Openings")];
const plasterVolume = [ask("Length", "m"), ask("Height", "m"), ask("Sides", "1 or 2"), ask("Thickness", "m, e.g. 0.016"),
  calc("plaster area", "Length × Height × Sides"), calc("plaster volume", "plaster area × Thickness")];
const floor = [ask("Length", "m"), ask("Width", "m"), calc("area", "Length × Width")];

export const STEP_RECIPES: StepRecipeTemplate[] = [
  // Concrete
  { key: "concrete-volume", group: "Concrete", name: "Concrete volume (slab, footing, beam, column)",
    note: "Cu.m of concrete. For ready-mix, or as the first part of cement, sand and gravel.",
    keywords: ["concrete", "ready mix", "readymix"], steps: volume },
  { key: "concrete-cement", group: "Concrete", name: "Cement for concrete",
    note: "Bags. Type the bags per cu.m for your mix class and bag size (40 or 50 kg).",
    keywords: ["cement", "portland"], steps: [...volume, ask("Cement factor", "bags per cu.m"), calc("cement", "ceil(volume × Cement factor)")] },
  { key: "concrete-sand", group: "Concrete", name: "Sand for concrete",
    note: "Cu.m. Type the sand per cu.m of concrete for your mix class.",
    keywords: ["sand"], steps: [...volume, ask("Sand factor", "cu.m per cu.m"), calc("sand", "volume × Sand factor")] },
  { key: "concrete-gravel", group: "Concrete", name: "Gravel for concrete",
    note: "Cu.m. Type the gravel per cu.m of concrete for your mix class.",
    keywords: ["gravel", "aggregate"], steps: [...volume, ask("Gravel factor", "cu.m per cu.m"), calc("gravel", "volume × Gravel factor")] },

  // Masonry
  { key: "chb", group: "Masonry (CHB)", name: "CHB pieces from wall area",
    note: "Pieces. 12.5 CHB per sqm (10, 15 or 20 × 20 × 40 cm); openings = doors and windows in sqm.",
    keywords: ["chb", "hollow block", "block"], steps: [...wall, ask("Breakage", "%"), calc("CHB", "ceil(wall area × 12.5 × (1 + Breakage%))")] },
  { key: "chb-mortar-cement", group: "Masonry (CHB)", name: "Cement for CHB laying (mortar)",
    note: "Bags. Type the cement per sqm of wall for your CHB size and mortar class.",
    keywords: ["cement", "mortar", "portland"], steps: [...wall, ask("Cement factor", "bags per sqm"), calc("cement", "ceil(wall area × Cement factor)")] },
  { key: "chb-mortar-sand", group: "Masonry (CHB)", name: "Sand for CHB laying (mortar)",
    note: "Cu.m. Type the sand per sqm of wall for your CHB size.",
    keywords: ["sand"], steps: [...wall, ask("Sand factor", "cu.m per sqm"), calc("sand", "wall area × Sand factor")] },
  { key: "chb-cell-filler", group: "Masonry (CHB)", name: "Mortar filler for CHB cells",
    note: "Cu.m of filler; multiply by your mortar factors for cement and sand.",
    keywords: ["filler", "mortar"], steps: [ask("Number of CHB", "pcs"), ask("Cell volume", "cu.m, one cell"), ask("Cells per block", "pcs"),
      calc("filler volume", "Number of CHB × Cells per block × Cell volume")] },
  { key: "plaster-cement", group: "Plastering", name: "Cement for plastering",
    note: "Bags. Type the cement per cu.m of mortar for your plaster class.",
    keywords: ["cement", "plaster", "portland"], steps: [...plasterVolume, ask("Cement factor", "bags per cu.m"), calc("cement", "ceil(plaster volume × Cement factor)")] },
  { key: "plaster-sand", group: "Plastering", name: "Sand for plastering",
    note: "Cu.m. Type the sand per cu.m of mortar.",
    keywords: ["sand", "plaster"], steps: [...plasterVolume, ask("Sand factor", "cu.m per cu.m"), calc("sand", "plaster volume × Sand factor")] },

  // Steel
  { key: "rebar-bars", group: "Steel reinforcement", name: "Rebar for a slab or wall (one direction)",
    note: "Commercial bars. Bars run along Length, spaced across Width; bar length usually 6, 7.5, 9 or 12 m.",
    keywords: ["rebar", "deformed", "bar", "rsb", "steel"], steps: [ask("Length", "m"), ask("Width", "m"), ask("Spacing", "m"),
      ask("Bar length", "m"), ask("Waste", "%"),
      calc("number of runs", "ceil(Width ÷ Spacing) + 1"), calc("total length", "number of runs × Length"),
      calc("bars", "ceil(total length ÷ Bar length × (1 + Waste%))")] },
  { key: "rebar-member", group: "Steel reinforcement", name: "Main bars of beams or columns",
    note: "Commercial bars. Add the splice or hook length per bar if needed.",
    keywords: ["rebar", "bar", "rsb", "steel"], steps: [ask("Member length", "m"), ask("Bars per member", "pcs"), ask("How many members", "pcs"),
      ask("Splice and hooks", "m per bar"), ask("Bar length", "m"),
      calc("total length", "(Member length + Splice and hooks) × Bars per member × How many members"),
      calc("bars", "ceil(total length ÷ Bar length)")] },
  { key: "ties", group: "Steel reinforcement", name: "Stirrups or lateral ties",
    note: "Commercial bars for the ties.",
    keywords: ["stirrup", "tie", "rebar", "bar"], steps: [ask("Member length", "m"), ask("Spacing", "m"), ask("How many members", "pcs"),
      ask("Length of one tie", "m"), ask("Bar length", "m"),
      calc("ties", "(ceil(Member length ÷ Spacing) + 1) × How many members"),
      calc("bars", "ceil(ties × Length of one tie ÷ Bar length)")] },
  { key: "tie-wire", group: "Steel reinforcement", name: "Tie wire",
    note: "Kg. Type the wire length per tie and the metres of wire per kg of your gauge.",
    keywords: ["tie wire", "wire", "g.i wire"], steps: [ask("Crossings", "pcs"), ask("Wire per tie", "m"), ask("Metres per kg", "m"),
      calc("tie wire", "Crossings × Wire per tie ÷ Metres per kg")] },

  // Tiles and finishes
  { key: "tiles", group: "Tiles and finishes", name: "Floor or wall tiles",
    note: "Pieces. Tile size in cm, e.g. 60 × 60; breakage 5 to 10%.",
    keywords: ["tile", "tiles", "granite", "marble", "ceramic"], steps: [...floor, ask("Tile length", "cm"), ask("Tile width", "cm"), ask("Breakage", "%"),
      calc("one tile", "(Tile length ÷ 100) × (Tile width ÷ 100)"), calc("tiles", "ceil(area ÷ one tile × (1 + Breakage%))")] },
  { key: "tile-bond", group: "Tiles and finishes", name: "Tile cement paste or adhesive",
    note: "Bags. Type the bags per sqm (or the sqm per bag printed on the product, as 1 ÷ that).",
    keywords: ["adhesive", "thinset", "tile bond", "cement"], steps: [...floor, ask("Bags per sqm", "bags"), calc("bags", "ceil(area × Bags per sqm)")] },
  { key: "grout", group: "Tiles and finishes", name: "Grout or joint filler",
    note: "Kg (or bags, matching your factor).",
    keywords: ["grout", "joint filler", "white cement"], steps: [...floor, ask("Grout per sqm", "kg"), calc("grout", "area × Grout per sqm")] },
  { key: "paint", group: "Tiles and finishes", name: "Paint",
    note: "Gallons. Coverage is on the can (sqm per gallon per coat).",
    keywords: ["paint", "primer", "enamel", "latex", "flat wall", "skim"], steps: [ask("Area", "sqm"), ask("Coats", "pcs"), ask("Coverage", "sqm per gallon"),
      calc("gallons", "ceil(Area × Coats ÷ Coverage)")] },
  { key: "waterproofing", group: "Tiles and finishes", name: "Waterproofing",
    note: "Pails, gallons or litres, matching the coverage you type.",
    keywords: ["waterproof", "membrane", "elastomeric", "sealant"], steps: [ask("Area", "sqm"), ask("Coats", "pcs"), ask("Coverage", "sqm per unit"),
      calc("units", "ceil(Area × Coats ÷ Coverage)")] },

  // Forms, lumber and roofing
  { key: "forms", group: "Forms, lumber and roofing", name: "Plywood forms for beams",
    note: "Plywood sheets (1.22 × 2.44 m). Sides and bottom of each beam.",
    keywords: ["plywood", "form", "marine"], steps: [ask("Beam length", "m"), ask("Beam depth", "m"), ask("Beam width", "m"), ask("How many beams", "pcs"),
      ask("Waste", "%"), calc("form area", "Beam length × (2 × Beam depth + Beam width) × How many beams"),
      calc("plywood", "ceil(form area ÷ (1.22 × 2.44) × (1 + Waste%))")] },
  { key: "lumber", group: "Forms, lumber and roofing", name: "Lumber in board feet",
    note: "Board feet.",
    keywords: ["lumber", "coco", "wood", "bd.ft", "board feet"], steps: [ask("Pieces", "pcs"), ask("Thickness", "in"), ask("Width", "in"), ask("Length", "ft"),
      calc("board feet", "Pieces × Thickness × Width × Length ÷ 12")] },
  { key: "roofing", group: "Forms, lumber and roofing", name: "Roofing sheets",
    note: "Sheets. Effective width = covered width after the side lap.",
    keywords: ["roof", "roofing", "long span", "longspan", "corrugated", "g.i sheet"], steps: [ask("Roof width", "m, along the eaves"),
      ask("Roof length", "m, eaves to ridge"), ask("Effective width", "m"), ask("Sheet length", "m"),
      calc("sheets across", "ceil(Roof width ÷ Effective width)"), calc("rows", "ceil(Roof length ÷ Sheet length)"),
      calc("sheets", "sheets across × rows")] },
  { key: "fill", group: "Forms, lumber and roofing", name: "Filling material",
    note: "Cu.m, with the extra for compaction.",
    keywords: ["fill", "filling", "backfill", "escombro"], steps: [...floor, ask("Depth", "m"), ask("Compaction", "%"),
      calc("fill", "area × Depth × (1 + Compaction%)")] },

  // Labor
  { key: "man-days", group: "Labor", name: "Man-days",
    note: "Days of work of a crew.",
    keywords: ["labor", "laborer", "mason", "carpenter", "skilled", "helper", "painter", "tile setter", "foreman", "engineer"],
    steps: [ask("Days", "days"), ask("Workers", "pcs"), calc("man days", "Days × Workers")] },
  { key: "output", group: "Labor", name: "Man-days from output per day",
    note: "Man-days, e.g. 100 sqm of tiling at 10 sqm a day = 10.",
    keywords: ["labor", "skilled", "mason", "tile setter", "painter", "installer"],
    steps: [ask("Work quantity", "sqm"), ask("Output per day", "sqm per man-day"), calc("man days", "ceil(Work quantity ÷ Output per day)")] },
];

/** Recipes whose keywords appear in the material's name: listed first as "Suggested". */
export function suggestedRecipes(itemName: string) {
  const name = ` ${itemName.toLowerCase()} `;
  return STEP_RECIPES.filter((recipe) => recipe.keywords.some((word) => name.includes(word)));
}
