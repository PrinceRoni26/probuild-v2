/**
 * App shell layout (D-106, D-109, D-117) and whole-row links (D-123): the sidebar beside the page at 15rem wide, and on phones the menu as a drawer that
 * slides in from the left over a dimmed backdrop. Rendered as a <style> tag by AppSidebar, not built into the app's
 * style sheet, so it is in every page's HTML and never drops out while the dev server rebuilds styles.
 * 48rem = Tailwind's md breakpoint.
 */
export const SHELL_LAYOUT_CSS = `
@media (min-width: 48rem) {
  .app-shell { flex-direction: row; }
  .app-sidebar { width: 15rem; height: 100vh; }
  .app-drawer-backdrop { display: none; }
}
@media (max-width: 47.99rem) {
  .app-drawer {
    position: fixed; top: 0; bottom: 0; left: 0; z-index: 60;
    width: min(18rem, 85vw); overflow-y: auto; overscroll-behavior: contain;
    background: var(--sidebar); box-shadow: 0 0 40px rgb(0 0 0 / 0.25);
    transform: translateX(-100%); visibility: hidden;
    transition: transform 250ms cubic-bezier(0.32, 0.72, 0, 1), visibility 0s linear 250ms;
  }
  .app-drawer[data-open="true"] {
    transform: translateX(0); visibility: visible;
    transition: transform 250ms cubic-bezier(0.32, 0.72, 0, 1);
  }
  .app-drawer-backdrop {
    position: fixed; inset: 0; z-index: 55; background: rgb(0 0 0 / 0.45);
    opacity: 0; pointer-events: none; transition: opacity 250ms ease-out;
  }
  .app-drawer-backdrop[data-open="true"] { opacity: 1; pointer-events: auto; }
}
/* Wide tables as cards on phones (PhoneCards, D-117). */
@media (max-width: 639.98px) {
  /* D-118: a one-column grid may shrink to the screen; without this, one wide child (a card, a toolbar) stretched
     the grid, the page grew wider than the phone, and the page bar's Next button ended up off-screen. */
  main .grid:not([class^="grid-cols-"]):not([class*=" grid-cols-"]):not([style*="grid-template-columns"]) {
    grid-template-columns: minmax(0, 1fr);
  }
  .phone-cards { overflow-x: visible !important; contain: none !important; }
  .phone-cards table { min-width: 0 !important; width: 100% !important; table-layout: auto !important; }
  .phone-cards thead { display: none; }
  .phone-cards table, .phone-cards tbody, .phone-cards tfoot, .phone-cards tr { display: block; }
  .phone-cards tbody > tr, .phone-cards tfoot > tr { padding: 0.75rem 1rem; border-bottom: 1px solid var(--border); }
  .phone-cards tbody > tr > *, .phone-cards tfoot > tr > * {
    display: flex; justify-content: space-between; align-items: baseline; gap: 1rem;
    padding: 0.2rem 0 !important; border: 0 !important; text-align: right; white-space: normal !important; max-width: none !important;
  }
  .phone-cards tbody > tr > *:first-child { text-align: left; font-weight: 600; }
  .phone-cards tbody > tr > *[data-label]:not([data-label=""])::before,
  .phone-cards tfoot > tr > *[data-label]:not([data-label=""])::before {
    content: attr(data-label); flex-shrink: 0; text-align: left; font-weight: 400; font-size: 0.8125rem; color: var(--muted-foreground);
  }
  .phone-cards tbody > tr > *:empty, .phone-cards tfoot > tr > *:empty { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .app-drawer, .app-drawer[data-open="true"], .app-drawer-backdrop { transition: none; }
}
/* D-123 / D-126: a table row or card that holds a [data-row-link] opens that link from anywhere on it.
   The click is handled by RowLinkClicks; CSS only shows that the row is clickable. */
:is(tr, [role="row"], [data-row-card]):has(a[data-row-link]) {
  cursor: pointer;
}
:is(tr, [role="row"]):has(a[data-row-link]):hover {
  background-color: color-mix(in oklab, var(--muted) 70%, transparent);
}
[data-row-card]:has(a[data-row-link]):hover {
  border-color: color-mix(in oklab, var(--primary) 45%, var(--border));
}
[data-row-card]:has(a[data-row-link]):is(li):hover {
  background-color: color-mix(in oklab, var(--muted) 50%, transparent);
}
`;
