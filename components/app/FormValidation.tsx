"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { formatPesoField, isPesoField } from "@/lib/pesoInput";
import { clearField, fieldMessage, inLegacyScope, isFieldElement, markField, syncCustomChecks } from "@/lib/fieldErrors";

/**
 * One listener for every form (D-050). When a form is submitted (or `validateFields`
 * runs) and a field fails its HTML constraints (`required`, `min`, `max`, `pattern`…),
 * the browser fires `invalid` on it. Here that becomes: red border + message under the
 * field, focus on the first bad field, and one toast. Typing a valid value clears it.
 * Mounted once in the root layout.
 */
export function FormValidation() {
  useEffect(() => {
    let batch: HTMLElement[] = [];

    function onInvalid(event: Event) {
      const field = event.target;
      if (!isFieldElement(field) || inLegacyScope(field)) return;
      event.preventDefault(); // no browser bubble; we show our own message
      markField(field, fieldMessage(field));
      field.setAttribute("data-client-invalid", ""); // a browser check failed (not a server error)
      batch.push(field);
      if (batch.length === 1) {
        // One `invalid` event per field, dispatched one by one: wait a tick to collect them all.
        setTimeout(() => {
          const first = batch[0];
          const count = batch.length;
          batch = [];
          first.focus({ preventScroll: true });
          first.scrollIntoView({ block: "center", behavior: "smooth" });
          toast.error(count === 1 ? "Check the highlighted field." : `Check the ${count} highlighted fields.`, { id: "form-validation" });
        }, 0);
      }
    }

    function onEdit(event: Event) {
      const field = event.target;
      // Peso fields: add thousands separators as the user types (before React reads the value).
      if (event.type === "input" && isPesoField(field) && !inLegacyScope(field)) formatPesoField(field, true);
      if (!isFieldElement(field) || inLegacyScope(field)) return;
      syncCustomChecks(field);
      if (field.hasAttribute("data-auto-invalid") && field.validity.valid) clearField(field);
      // An edit can fill other fields in code (e.g. picking a catalog item sets the
      // description, unit and price). After React re-renders, clear any marked field
      // that is now valid, so it does not stay red with a value in it.
      setTimeout(recheckMarked, 0);
    }

    function recheckMarked() {
      // Only fields a browser check flagged: a server error stays until that field is edited.
      document.querySelectorAll("[data-client-invalid]").forEach((field) => {
        if (!isFieldElement(field) || inLegacyScope(field)) return;
        syncCustomChecks(field);
        if (field.validity.valid) clearField(field);
      });
    }

    // Before the browser checks a form on submit, refresh the custom checks so a
    // field that was never typed in (e.g. a pre-filled amount) is checked too.
    function onSubmitClick(event: Event) {
      const button = (event.target as Element | null)?.closest?.('button[type="submit"], button:not([type]), input[type="submit"]');
      const form = button instanceof HTMLButtonElement || button instanceof HTMLInputElement ? button.form : null;
      if (!form || inLegacyScope(form)) return;
      form.querySelectorAll("input, textarea").forEach((field) => {
        if (isFieldElement(field)) syncCustomChecks(field);
      });
    }

    // Peso fields that appear with a value (edit forms, saved estimates) get separators too.
    // Display only: no input event, so a loaded value never counts as the user's edit
    // (e.g. an estimate showing "unsaved changes" right after it was saved). The form state
    // keeps the plain number, and lib/money.ts reads both forms the same.
    function formatNewPesoFields(root: ParentNode) {
      root.querySelectorAll<HTMLInputElement>('input[data-kind="peso"]').forEach((input) => {
        if (!inLegacyScope(input)) formatPesoField(input, false);
      });
    }
    formatNewPesoFields(document);
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        mutation.addedNodes.forEach((node) => {
          if (node instanceof Element) formatNewPesoFields(node.matches('input[data-kind="peso"]') ? node.parentElement ?? node : node);
        });
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });

    document.addEventListener("click", onSubmitClick, true);
    document.addEventListener("invalid", onInvalid, true);
    document.addEventListener("input", onEdit, true);
    document.addEventListener("change", onEdit, true);
    return () => {
      observer.disconnect();
      document.removeEventListener("click", onSubmitClick, true);
      document.removeEventListener("invalid", onInvalid, true);
      document.removeEventListener("input", onEdit, true);
      document.removeEventListener("change", onEdit, true);
    };
  }, []);
  return null;
}
