/** "₱250k", "₱1.2M" for chart labels; full pesos everywhere else. */
export function compactPeso(cents: number) {
  const pesos = cents / 100;
  if (pesos >= 1_000_000) return `₱${(pesos / 1_000_000).toFixed(pesos >= 10_000_000 ? 0 : 1).replace(/\.0$/, "")}M`;
  if (pesos >= 1_000) return `₱${Math.round(pesos / 1_000)}k`;
  return `₱${Math.round(pesos)}`;
}
