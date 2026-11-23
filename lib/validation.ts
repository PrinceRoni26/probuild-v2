import { z } from "zod";
import { isIsoDate } from "@/lib/dates";
import { parsePesoToCents, parseQuantityToHundredths } from "@/lib/money";

export const id = z.uuid({ message: "A record reference is missing." });
export const version = z.number().int().positive();

export const requiredText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required.`)
    .max(max, `${label} must be ${max} characters or fewer.`);

export const optionalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer.`)
    .optional()
    .transform((value) => value || null);

export const isoDate = (label: string) =>
  z.string().refine(isIsoDate, `${label} must be a valid date.`);

/** Peso amount as text -> number with exactly 2 decimals (safe for numeric params). */
export const pesoAmount = (label: string, { allowZero = false } = {}) =>
  z.union([z.string(), z.number()]).transform((value, ctx) => {
    const cents = parsePesoToCents(value);
    if (cents === null || (!allowZero && cents === 0)) {
      ctx.addIssue({ code: "custom", message: `${label} must be ${allowZero ? "zero or more" : "greater than zero"}.` });
      return z.NEVER;
    }
    return cents / 100;
  });

export const quantity = (label: string, { allowZero = false } = {}) =>
  z.union([z.string(), z.number()]).transform((value, ctx) => {
    const hundredths = parseQuantityToHundredths(value);
    if (hundredths === null || (!allowZero && hundredths === 0)) {
      ctx.addIssue({ code: "custom", message: `${label} must be ${allowZero ? "zero or more" : "greater than zero"} (up to 2 decimals).` });
      return z.NEVER;
    }
    return hundredths / 100;
  });

export const decision = z.enum(["approve", "return"]);

/**
 * Generated RPC types mark every parameter as non-null. Use this to send a real
 * SQL NULL for optional parameters (undefined would drop the key entirely).
 */
export function sqlNull<T>(value: T | null | undefined): T {
  return (value ?? null) as T;
}
