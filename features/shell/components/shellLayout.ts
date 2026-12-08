/**
 * App shell layout (D-106): the sidebar beside the page at 15rem wide. Rendered as a <style> tag by AppSidebar, not
 * built into the app's style sheet, so it is in every page's HTML and the sidebar can never fill the whole screen
 * while the dev server rebuilds styles. 48rem = Tailwind's md breakpoint.
 */
export const SHELL_LAYOUT_CSS = `
@media (min-width: 48rem) {
  .app-shell { flex-direction: row; }
  .app-sidebar { width: 15rem; height: 100vh; }
}
`;
