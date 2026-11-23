/**
 * Money helpers. All arithmetic is done in integer centavos (cents).
 * The database stores numeric(14,2); convert at the edges only.
 */

export type Cents = number;

const MONEY_PATTERN = /^\d{1,12}(\.\d{1,2})?$/;
const QUANTITY_PATTERN = /^\d{1,12}(\.\d{1,2})?$/;

function clean(input: string) {
  return input.replace(/[₱,\s]/g, "");
}

/** "1,234.5" -> 123450. Returns null when the text is not a valid amount. */
export function parsePesoToCents(input: string | number): Cents | null {
  const text = clean(String(input ?? ""));
  if (!MONEY_PATTERN.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

/** Quantity with up to 2 decimals, as hundredths. "2.5" -> 250. */
export function parseQuantityToHundredths(input: string | number): number | null {
  const text = clean(String(input ?? ""));
  if (!QUANTITY_PATTERN.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

/** Value from the database (numeric arrives as number or string) -> cents. */
export function toCents(value: number | string | null | undefined): Cents {
  if (value === null || value === undefined || value === "") return 0;
  return Math.round(Number(value) * 100);
}

/** Cents -> decimal string for an RPC numeric parameter ("1234.50"). */
export function centsToDecimal(cents: Cents): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

export function hundredthsToDecimal(hundredths: number): string {
  return centsToDecimal(hundredths);
}

/** round(quantity × unit cost), half-up, matching Postgres round(numeric, 2). */
export function lineTotalCents(quantityHundredths: number, unitCents: Cents): Cents {
  return Math.round((quantityHundredths * unitCents) / 100);
}

export function sumCents(values: Cents[]): Cents {
  return values.reduce((total, value) => total + value, 0);
}

const pesoFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
});

export function formatPeso(cents: Cents): string {
  return pesoFormatter.format(cents / 100);
}

/** Format a database numeric directly. */
export function formatPesoValue(value: number | string | null | undefined): string {
  return formatPeso(toCents(value));
}

export function formatQuantity(value: number | string | null | undefined): string {
  return new Intl.NumberFormat("en-PH", { maximumFractionDigits: 2 }).format(Number(value ?? 0));
}
