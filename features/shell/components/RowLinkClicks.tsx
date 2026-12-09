"use client";

import { useEffect } from "react";

const ROW = 'tr, [role="row"], [data-row-card]';
const INTERACTIVE = 'a, button, input, select, textarea, summary, label, [role="button"], [contenteditable="true"]';

function rowLink(event: MouseEvent): HTMLAnchorElement | null {
  const target = event.target instanceof Element ? event.target : null;
  if (!target || target.closest(INTERACTIVE)) return null;
  const row = target.closest(ROW);
  const link = row?.querySelector<HTMLAnchorElement>("a[data-row-link]");
  if (!link) return null;
  // Selecting text in a row is not a click on it.
  if (window.getSelection()?.toString()) return null;
  return link;
}

/**
 * D-123 / D-126: a row or card that holds an a[data-row-link] opens that link from anywhere on it.
 * One listener for the whole app, instead of stretching the link over the row with ::after
 * (that made every row hover look like a hover on the name, and Safari can place it wrongly on table rows).
 */
export function RowLinkClicks() {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      const link = rowLink(event);
      if (!link) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey) {
        window.open(link.href, "_blank", "noopener");
        return;
      }
      link.click(); // Next <Link> handles it as a client navigation.
    };
    const onAux = (event: MouseEvent) => {
      if (event.button !== 1) return;
      const link = rowLink(event);
      if (link) window.open(link.href, "_blank", "noopener");
    };
    document.addEventListener("click", onClick);
    document.addEventListener("auxclick", onAux);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("auxclick", onAux);
    };
  }, []);
  return null;
}
