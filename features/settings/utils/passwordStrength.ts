/** Password strength guide for the change-password form (D-095). Pure: no JSX, no hooks. */

export type StrengthLevel = 0 | 1 | 2 | 3 | 4;

export const STRENGTH_LABELS: Record<StrengthLevel, string> = {
  0: "Too short",
  1: "Weak",
  2: "Fair",
  3: "Good",
  4: "Strong",
};

export type StrengthRule = { key: string; label: string; met: boolean };

const COMMON = [
  "password", "passw0rd", "qwerty", "letmein", "welcome", "admin", "iloveyou", "monkey", "dragon",
  "probuild", "prodisenyo", "123456", "abc123", "111111", "000000",
];

/** True for runs like "aaaa", "1234", "abcd", "4321" that make a password easy to guess. */
function hasEasyRun(value: string) {
  const lower = value.toLowerCase();
  for (let i = 0; i + 3 < lower.length; i += 1) {
    const codes = [0, 1, 2, 3].map((offset) => lower.charCodeAt(i + offset));
    const steps = codes.slice(1).map((code, index) => code - codes[index]);
    if (steps.every((step) => step === 0) || steps.every((step) => step === 1) || steps.every((step) => step === -1)) return true;
  }
  return false;
}

export function passwordStrength(value: string, { minLength = 8, avoid = [] as string[] } = {}) {
  const lower = value.toLowerCase();
  const personal = avoid.map((word) => word.trim().toLowerCase()).filter((word) => word.length >= 3);
  const rules: StrengthRule[] = [
    { key: "length", label: `At least ${minLength} characters`, met: value.length >= minLength },
    { key: "case", label: "Upper and lower case letters", met: /[a-z]/.test(value) && /[A-Z]/.test(value) },
    { key: "number", label: "A number", met: /\d/.test(value) },
    { key: "symbol", label: "A symbol, like ! @ # or a space", met: /[^A-Za-z0-9]/.test(value) },
  ];
  const guessable = COMMON.some((word) => lower.includes(word)) || personal.some((word) => lower.includes(word)) || hasEasyRun(value);

  if (!value || value.length < minLength) return { level: 0 as StrengthLevel, rules, guessable };
  let score = rules.filter((rule) => rule.met).length; // 1–4, length always met here
  if (value.length >= 12) score += 1;
  if (value.length >= 16) score += 1;
  // 8 characters with two kinds is only Fair; Strong needs length on top of variety.
  const level = (guessable ? (score >= 5 ? 2 : 1) : score <= 2 ? 1 : score === 3 ? 2 : score === 4 ? 3 : 4) as StrengthLevel;
  return { level, rules, guessable };
}
