/**
 * App shell layout (D-106, D-109): the sidebar beside the page at 15rem wide, and on phones the menu as a drawer that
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
@media (prefers-reduced-motion: reduce) {
  .app-drawer, .app-drawer[data-open="true"], .app-drawer-backdrop { transition: none; }
}
`;
