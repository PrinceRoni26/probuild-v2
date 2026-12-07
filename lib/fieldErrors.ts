/**
 * Field-level error marking shared by every V2 form (D-050).
 *
 * A field is marked by setting `aria-invalid="true"` (red border via the input styles)
 * and writing the message into its FormField error slot (`#<id>-error`). Marks set here
 * carry `data-auto-invalid` so they can be cleared without touching aria-invalid values
 * that a component sets itself (e.g. "more than the balance").
 *
 * Client-only (touches the DOM). GMEA screens keep their own validation (D-043), so
 * anything inside `.gmea-legacy` is left alone.
 */

import { parsePesoToCents, parseQuantityToHundredths } from "@/lib/money";

export type FieldElement = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

export function isFieldElement(target: EventTarget | null): target is FieldElement {
  return target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement;
}

export function inLegacyScope(element: Element) {
  return Boolean(element.closest(".gmea-legacy"));
}

/** The field's name as the user sees it, without "(optional)", units or a "*". */
export function fieldLabel(field: Element): string {
  let text = "";
  if (field.id) text = document.querySelector(`label[for="${CSS.escape(field.id)}"]`)?.textContent ?? "";
  if (!text) {
    const labelledBy = field.getAttribute("aria-labelledby")?.split(" ")[0];
    if (labelledBy) text = document.getElementById(labelledBy)?.textContent ?? "";
  }
  if (!text) text = field.getAttribute("aria-label") ?? "";
  if (!text && field instanceof HTMLInputElement && field.type === "radio") {
    text = field.closest("fieldset")?.querySelector("legend")?.textContent ?? "";
  }
  return text
    .replace(/\(optional\)|\(required\)|\*/gi, "")
    .replace(/\s*\([^)]*\)\s*$/, "") // units such as "(₱)" or "(%)"
    .replace(/\s+/g, " ")
    .trim();
}

/** "Estimate engineer" -> "estimate engineer"; keeps acronyms like "PO file" or "OR / invoice no.". */
function lowerFirst(text: string) {
  return /^[A-Z][a-z]/.test(text) ? text[0].toLowerCase() + text.slice(1) : text;
}

function manilaToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
}

function prettyDate(iso: string) {
  const date = new Date(`${iso}T00:00:00`);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" });
}

/** The message for an empty required field, worded for its label. */
function requiredMessage(field: FieldElement, label: string) {
  if (!label) return "Fill in this field.";
  if (field instanceof HTMLInputElement && field.type === "file") return `Attach the ${lowerFirst(label)}.`;
  if (field instanceof HTMLInputElement && field.type === "radio") return `Choose the ${lowerFirst(label)}.`;
  if (field instanceof HTMLSelectElement) return `Choose the ${lowerFirst(label)}.`;
  if (field instanceof HTMLInputElement && field.type === "date") return `Enter the ${lowerFirst(label)}.`;
  if (label.endsWith("?")) return "Please answer this question.";
  return `${label} is required.`;
}

/** Plain-language message for a field that failed its HTML constraints, naming the field. */
export function fieldMessage(field: FieldElement): string {
  const v = field.validity;
  const label = fieldLabel(field);
  const name = label || "This field";
  if (v.customError) return field.validationMessage;
  if (v.valueMissing) return requiredMessage(field, label);
  if (v.badInput) return field instanceof HTMLInputElement && field.type === "date" ? `Enter a valid date for ${lowerFirst(name)}.` : `${name} must be a number.`;
  if (field instanceof HTMLInputElement) {
    const isDate = field.type === "date";
    if (v.rangeUnderflow) {
      if (!isDate) return `${name} must be ${field.min} or more.`;
      return field.min === manilaToday() ? `${name} can't be in the past.` : `${name} can't be before ${prettyDate(field.min)}.`;
    }
    if (v.rangeOverflow) {
      if (!isDate) return `${name} must be ${field.max} or less.`;
      return field.max === manilaToday() ? `${name} can't be in the future.` : `${name} can't be after ${prettyDate(field.max)}.`;
    }
    if (v.tooShort) return `${name} needs at least ${field.minLength} characters.`;
    if (v.typeMismatch) return field.type === "email" ? "Enter a valid email address, e.g. name@company.com." : `Enter a valid ${lowerFirst(name)}.`;
    if (v.patternMismatch) return field.title || `Check the format of ${lowerFirst(name)}.`;
    if (v.stepMismatch) return `${name} has too many decimal places.`;
  }
  return field.validationMessage || `Check ${lowerFirst(name)}.`;
}

function errorSlot(field: Element) {
  return field.id ? document.getElementById(`${field.id}-error`) : null;
}

/** Radios share one mark: the whole group turns red. */
function groupOf(field: FieldElement): FieldElement[] {
  if (field instanceof HTMLInputElement && field.type === "radio" && field.name) {
    const scope = field.form ?? document;
    return Array.from(scope.querySelectorAll<HTMLInputElement>(`input[type="radio"][name="${CSS.escape(field.name)}"]`));
  }
  return [field];
}

export function markField(field: FieldElement, message: string) {
  for (const element of groupOf(field)) {
    element.setAttribute("aria-invalid", "true");
    element.setAttribute("data-auto-invalid", "");
  }
  const slot = errorSlot(field);
  if (slot) {
    slot.textContent = message;
    const describedBy = new Set((field.getAttribute("aria-describedby") ?? "").split(" ").filter(Boolean));
    describedBy.add(slot.id);
    field.setAttribute("aria-describedby", Array.from(describedBy).join(" "));
  }
}

export function clearField(field: FieldElement) {
  for (const element of groupOf(field)) {
    if (!element.hasAttribute("data-auto-invalid")) continue;
    element.removeAttribute("aria-invalid");
    element.removeAttribute("data-auto-invalid");
  }
  field.removeAttribute("data-client-invalid");
  const slot = errorSlot(field);
  if (slot) slot.textContent = "";
}

/**
 * Checks the browser can't do by itself, kept in the field's custom validity:
 * - whitespace-only text in a required field counts as empty;
 * - `data-kind="peso"` / `data-kind="quantity"`: same format the server accepts
 *   (lib/money.ts), and more than zero unless `data-allow-zero` is set.
 */
export function syncCustomChecks(field: FieldElement) {
  if (field instanceof HTMLSelectElement) return;
  if (field instanceof HTMLInputElement && ["file", "radio", "checkbox", "date", "number"].includes(field.type)) return;
  field.setCustomValidity(customMessage(field));
}

function customMessage(field: HTMLInputElement | HTMLTextAreaElement) {
  const value = field.value;
  if (field.required && value.length > 0 && value.trim().length === 0) return requiredMessage(field, fieldLabel(field));
  const kind = field.dataset.kind;
  if ((kind === "peso" || kind === "quantity") && value.trim()) {
    const name = fieldLabel(field) || (kind === "peso" ? "Amount" : "Quantity");
    const parsed = kind === "peso" ? parsePesoToCents(value) : parseQuantityToHundredths(value);
    if (parsed === null) {
      return kind === "peso"
        ? `Enter ${lowerFirst(name)} in pesos, e.g. 1500 or 1,500.50.`
        : `Enter ${lowerFirst(name)} as a number, up to 2 decimals.`;
    }
    if (parsed === 0 && !("allowZero" in field.dataset)) return `${name} must be more than zero.`;
  }
  return "";
}

/**
 * Marks fields named in a server error (`fieldErrors` from runAction). Looks inside the
 * open dialog first, then the page. Keys match the field's `name` or `data-field`.
 * Returns how many fields were found.
 */
export function markServerFieldErrors(fieldErrors: Record<string, string>) {
  const dialogs = document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]');
  const scope: ParentNode = dialogs.length ? dialogs[dialogs.length - 1] : document;
  let found = 0;
  let first: FieldElement | null = null;
  for (const [key, message] of Object.entries(fieldErrors)) {
    const selector = `[name="${CSS.escape(key)}"], [data-field="${CSS.escape(key)}"]`;
    const field = scope.querySelector(selector) ?? document.querySelector(selector);
    if (!isFieldElement(field) || inLegacyScope(field)) continue;
    markField(field, message);
    first ??= field;
    found += 1;
  }
  first?.focus({ preventScroll: false });
  return found;
}

/**
 * Checks every field in a container (a form, or an editor without a form). Marks the
 * invalid ones through the `invalid` events and returns false if any failed.
 */
export function validateFields(container: HTMLElement | null): boolean {
  if (!container) return true;
  container.querySelectorAll("input, textarea").forEach((field) => {
    if (isFieldElement(field)) syncCustomChecks(field);
  });
  if (container instanceof HTMLFormElement) return container.checkValidity();
  let ok = true;
  container.querySelectorAll<FieldElement>("input, select, textarea").forEach((field) => {
    if (isFieldElement(field) && !field.disabled && !field.checkValidity()) ok = false;
  });
  return ok;
}

/**
 * For checks a form does in code (e.g. a phone number format): marks the field with
 * this id red with the message, focuses it, and shows the same toast as other errors.
 */
export function flagField(fieldId: string, message: string) {
  const field = document.getElementById(fieldId);
  if (isFieldElement(field)) {
    markField(field, message);
    field.focus();
  }
  void import("sonner").then(({ toast }) => toast.error(message, { id: "form-validation" }));
}
