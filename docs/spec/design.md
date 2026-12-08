# ProBuild design rules

One look for every page, GMEA included (D-031, D-087). Colours, fonts and corners come from the
tokens in `app/globals.css`. When a screen breaks a rule here, fix the screen.

## Page

- The app frame pads the page and sets its width. A page adds no padding, background, min height
  or max width of its own.
- Sections are 24px apart (`gap-6` / `space-y-6`).
- Every page starts with `PageHeader`: title (`text-2xl font-semibold`), one short description
  (`text-sm text-muted-foreground`), actions on the right. No banners, hero blocks, photos or
  coloured header backgrounds.
- Page titles match their sidebar label, with main words capitalised ("Operating Expenses").

## Cards and numbers

- Card: `rounded-xl border bg-card shadow-xs`, padding `p-4` (tiles) or `p-5` (panels).
- Stat tiles use `Stat`: small uppercase label, value (`text-xl font-semibold`), short hint.
  Amber outline only when the number needs someone's action.
- Detail facts (client, location, dates) are plain text lines, not icon rows.

## Tabs

- One tab style everywhere: grey bar `rounded-lg bg-muted p-1`, gap 4px; tabs `rounded-md px-3`,
  `text-sm font-medium`, about 34–36px tall.
- Selected tab: `bg-card text-foreground shadow-xs`. Unselected: `text-muted-foreground`, and on
  hover only the text darkens to `text-foreground`.
- Count: small pill `rounded-full px-1.5 text-xs tabular-nums`, `bg-muted` on the selected tab.
- No underline tabs, no filled-teal selected tab, no colour fade when switching.

## Colour and hover

- Teal (`primary`) is for the main action button and links only.
- Hover never turns things teal or green. Rows and secondary buttons go `bg-muted/40` to `bg-muted`.
  Text goes from muted to `text-foreground`. The primary button just gets slightly lighter.
- Status uses `StatusBadge` (dot + label), never colour alone. Amber `attention` means "needs
  someone's action".
- No raw palette colours (`text-teal-700`, `#076d69`); use the tokens.

## Icons

- No decorative icons: none in stat tiles, headings, tabs, activity lists, fact rows or "Open" links.
- Icons are allowed only inside action buttons and menus (Add, Edit, Delete, Back, Search field),
  always with a text label or `aria-label`.
- Arrows are icons, never typed characters: "All unpaid POs" + `ArrowRight`, "Need more?" +
  `ChevronRight`, back links with `ArrowLeft`. No "→", "←", "›" or "↗" in text. A link that leads
  somewhere is a small text button (`text-primary`, hover `bg-muted`), not an underlined arrow.

## Lists and tables

- Rows are clickable as a whole (`onClick` on the row, a real button or link inside for keyboard).
  No stretched invisible overlays: Safari can spread them over nearby controls.
- Every list scales: numbered pages, a search box and filters (D-089). Use `useListView`,
  `ListToolbar` and `ListPagination` (`components/app/ListControls.tsx`).
- One page fits on one screen, so people page instead of scrolling: 10 rows for tables and lists,
  6 for card grids, 5 for side lists and tall cards (request cards, progress updates).
- Page bar: "Showing 1–10 of 140" on the left; ‹ 1 2 3 … 14 › on the right, current page filled teal.
- Search box first, then filter dropdowns ("Status: All statuses"), then "Clear filters" when any is set.
  A filtered list with no rows says "Nothing matches your search or filters." with a Clear button.
- On the CEO dashboard (desktop) the list and the detail panel each scroll inside their own box,
  sized to the screen; nothing is sticky (D-088). Other side panels (purchaser board) grow with the page.

## Loading

- Skeletons copy the real page: same header shape, same card grid, same table. Grey blocks only
  (`Skeleton`, `bg-muted`); no coloured skeleton blocks.
