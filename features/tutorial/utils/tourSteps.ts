/**
 * The estimator tutorial (D-139): four lessons run as a guided tour over the real screens, on a
 * practice project only the estimator sees. Every step says where the same thing is in the VACK
 * Excel quotation (DE and BOQ sheets).
 *
 * `target` is a `data-tour` attribute on the page, or (with `slot`) a <TourSlot> inside a dialog.
 * `advance`: "next" waits for Next; "click" moves on when the target is clicked; `{ appear }` moves
 * on when that selector shows up; "project-page" moves on once the new project's page opens.
 */
export type TourAdvance = "next" | "click" | "project-page" | { appear: string };
export type TourWhere = "home" | "project" | "estimate";

export type TourStep = {
  target: string;
  slot?: boolean;
  where: TourWhere;
  title: string;
  body: string;
  excel: string;
  advance: TourAdvance;
};

export type LessonId = "project" | "estimate" | "notepad" | "pdf";

export type Lesson = { id: LessonId; title: string; summary: string; needsPractice: boolean; steps: TourStep[] };

export const LESSONS: Lesson[] = [
  {
    id: "project",
    title: "1. Create a project",
    summary: "Start a practice project: name, location, client and optional dates.",
    needsPractice: false,
    steps: [
      {
        target: "new-project", where: "home", advance: "click",
        title: "Start a practice project",
        body: "Click New project. This one is for practice: only you can see it, and nothing is sent to the CEO.",
        excel: "Like opening a fresh copy of the quotation workbook.",
      },
      {
        target: "project-form", slot: true, where: "home", advance: "project-page",
        title: "Fill in the project",
        body: "Type the project name, location and client, e.g. VACK- 4 Storey Commercial Building · Blk 14 lot 14, Pueblo Business Park · Phil Agro Industrial Corp. Dates are optional; leave them empty if you don't know them yet. Then click Create project.",
        excel: "The PROJECT, LOCATION and OWNER lines at the top of the DE and BOQ sheets.",
      },
      {
        target: "project-edit", where: "project", advance: "next",
        title: "Change it any time",
        body: "Edit changes the name, client or dates later, for example once the start date is known.",
        excel: "In Excel you retyped the header on every sheet. Here you type it once and every PDF uses it.",
      },
      {
        target: "tab-estimate", where: "project", advance: "click",
        title: "Open the estimate",
        body: "Click the Estimate tab. Lesson 2 continues there.",
        excel: "This tab holds what the DE and BOQ sheets held.",
      },
    ],
  },
  {
    id: "estimate",
    title: "2. Build the estimate",
    summary: "BOQ items, materials, labor and equipment lines, locations, editing and copying.",
    needsPractice: true,
    steps: [
      {
        target: "add-boq-item", where: "estimate", advance: "click",
        title: "Add a BOQ item",
        body: "Each piece of work is a BOQ item with its own materials, labor and equipment. Click Add BOQ item.",
        excel: "One block of the DE sheet (Item no., Description, Quantity, Unit), and one row of the BOQ sheet.",
      },
      {
        target: "boq-dialog", slot: true, where: "estimate", advance: { appear: '[data-tour-slot="material-picker"]' },
        title: "Describe the work",
        body: "Type Item no. IV, Scope Flooring works, Quantity 834.2 and Unit sqm, then Save. Add material opens next.",
        excel: "Item IV · FLOORING WORKS · 834.2 · SQM on the VACK BOQ sheet.",
      },
      {
        target: "material-picker", slot: true, where: "estimate", advance: "next",
        title: "Add materials and labor",
        body: "Pick where it is used (e.g. Common/public areas). Choose A. Material, search \"tile\", pick a tile, type the quantity and press Enter. Then choose B. Labor and add a tile setter in man-days. Not in the catalog? Type the name and use Add … as a new item. Close the dialog when you are done, then click Next.",
        excel: "Each line is one row under A. MATERIAL COST, B. LABOR or C. EQUIPMENT: description, unit, quantity and unit cost. The amount is worked out for you.",
      },
      {
        target: "boq-section", where: "estimate", advance: "next",
        title: "Your DE block",
        body: "Click the BOQ item to open it: A, B and C subtotals, total direct cost, CP, OCM, VAT and the total cost of the item. Edit changes a line; Duplicate copies a whole BOQ item with its lines.",
        excel: "The same rows as a DE block, down to TOTAL COST OF ITEM (IV).",
      },
      {
        target: "save-status", where: "estimate", advance: "next",
        title: "It saves itself",
        body: "Your estimate saves about a second after each change. \"All changes saved\" means it is stored.",
        excel: "No Ctrl+S, and no emailing versions of the file back and forth.",
      },
    ],
  },
  {
    id: "notepad",
    title: "3. Notepad and pricing",
    summary: "Solve quantities in your own notepad per material; CP, OCM, VAT and the discount.",
    needsPractice: true,
    steps: [
      {
        target: "add-material", where: "estimate", advance: "click",
        title: "Solve quantities in your notepad",
        body: "Click Add material, pick the BOQ item and location, and pick a tile.",
        excel: "In Excel you solved quantities on paper, in spare cells or with a cell formula.",
      },
      {
        target: "material-picker", slot: true, where: "estimate", advance: "next",
        title: "Your notepad for this material",
        body: "Under the quantity, click Notepad for this material. In the Steps tab, click + Ask for a value for Length (m) and again for Width (m). Then + Calculate: name it area and click the chips Length × Width. Add another: number of chb = area × 12.5. Save notepad, open Run steps, type 6 and 3: each step shows its working (6 × 3 = 18, 18 × 12.5 = 225). Use as quantity fills it in. Add the line, close the dialog, then click Next.",
        excel: "Like the side calculations next to the DE sheet, but saved once per material and there every time you use it.",
      },
      {
        target: "edit-pricing", where: "estimate", advance: "click",
        title: "Indirect costs, VAT and discount",
        body: "Click Edit pricing.",
        excel: "Rows E, F and G of every DE block, and the bottom of the BOQ sheet.",
      },
      {
        target: "pricing-dialog", slot: true, where: "estimate", advance: "next",
        title: "Set the pricing",
        body: "CP and OCM are the two 10% lines. The third line, 2% VAT, is added only when you tick it. Choose how VAT applies (VAT exclusive for VACK) and type a discount if there is one. Close the dialog, then click Next.",
        excel: "10% CP (E), 10% OCM (F) and 2% VAT (G) on the DE sheet; DISCOUNT and GRAND TOTAL (VAT EXCLUSIVE) on the BOQ sheet.",
      },
      {
        target: "estimate-totals", where: "estimate", advance: "next",
        title: "The totals",
        body: "This bar shows the total project cost, the discount and the grand total while you work.",
        excel: "TOTAL PROJECT COST, DISCOUNT and GRAND TOTAL at the bottom of the BOQ sheet (VACK: ₱4,245,360.00).",
      },
    ],
  },
  {
    id: "pdf",
    title: "4. PDFs and submitting",
    summary: "The quotation and detailed PDFs, submitting to the CEO, and fixing a returned estimate.",
    needsPractice: true,
    steps: [
      {
        target: "generate-pdf", where: "estimate", advance: "click",
        title: "Make the PDFs",
        body: "Click Generate PDF.",
        excel: "The two sheets you used to print or export.",
      },
      {
        target: "quote-dialog", slot: true, where: "estimate", advance: "next",
        title: "Exclusions, terms and PDFs",
        body: "Check the exclusions and terms. Open PDF is the quotation; Detailed PDF shows every BOQ item with its materials, labor and equipment. Close the dialog, then click Next.",
        excel: "Open PDF = the BOQ sheet with EXCLUSIONS and TERMS AND CONDITIONS. Detailed PDF = the DE sheet.",
      },
      {
        target: "submit-estimate", where: "estimate", advance: "click",
        title: "Submit to the CEO",
        body: "Click Submit to CEO, then confirm. This is practice: nothing reaches the CEO.",
        excel: "Instead of sending the workbook to the CEO.",
      },
      {
        target: "practice-return", where: "estimate", advance: "click",
        title: "While it is with the CEO",
        body: "You cannot change it now, but you could Withdraw it to fix something. Let's pretend the CEO sent it back: click the button.",
        excel: "Instead of the CEO's comments coming back by chat or email.",
      },
      {
        target: "returned-notice", where: "estimate", advance: "next",
        title: "Fix and resubmit",
        body: "The CEO's reason shows here, and you get a notification. Make the change, then Submit to CEO again. That is the whole flow. For real projects, the CEO approves and starts the project.",
        excel: "The same loop you had with the workbook, without the files.",
      },
    ],
  },
];

export const lessonById = (id: LessonId) => LESSONS.find((lesson) => lesson.id === id)!;
