/**
 * Live thousands separators for peso fields (`data-kind="peso"`), D-050.
 * "1500000.5" -> "1,500,000.5" as the user types. The server and every client helper
 * parse with lib/money.ts, which ignores commas, so the stored value is unchanged.
 * Client-only.
 */

/** Keeps digits and one decimal point (max 2 decimals), then groups the whole part. */
export function formatPesoText(text: string): string {
  const cleaned = text.replace(/[^\d.]/g, "");
  const dot = cleaned.indexOf(".");
  const whole = (dot === -1 ? cleaned : cleaned.slice(0, dot)).replace(/^0+(?=\d)/, "");
  const fraction = dot === -1 ? null : cleaned.slice(dot + 1).replace(/\./g, "").slice(0, 2);
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return fraction === null ? grouped : `${grouped || "0"}.${fraction}`;
}

/** Characters that count for the caret (digits and the point; commas don't). */
const significant = (text: string) => text.replace(/[^\d.]/g, "").length;

const nativeSetter = Object.getOwnPropertyDescriptor(
  typeof HTMLInputElement === "undefined" ? Object : HTMLInputElement.prototype,
  "value",
)?.set;

/**
 * Formats the field in place and keeps the caret after the same digit. Uses the native
 * value setter so React's onChange still sees the new value on controlled inputs.
 * Returns true if the text changed.
 */
export function formatPesoField(input: HTMLInputElement, keepCaret: boolean): boolean {
  const before = input.value;
  const next = formatPesoText(before);
  if (next === before || !nativeSetter) return false;
  const caret = input.selectionStart ?? before.length;
  const digitsBeforeCaret = significant(before.slice(0, caret));
  nativeSetter.call(input, next);
  if (keepCaret && document.activeElement === input) {
    let position = 0;
    let seen = 0;
    while (position < next.length && seen < digitsBeforeCaret) {
      if (/[\d.]/.test(next[position])) seen += 1;
      position += 1;
    }
    input.setSelectionRange(position, position);
  }
  return true;
}

export function isPesoField(target: EventTarget | null): target is HTMLInputElement {
  return target instanceof HTMLInputElement && target.dataset.kind === "peso";
}
