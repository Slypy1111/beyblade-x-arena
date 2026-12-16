/**
 * 95% confidence two-sided z-score (Phi^-1(0.975)).
 */
export const Z_SCORE_95 = 1.959963984540054;

/**
 * Wilson Score Interval Lower Bound.
 * Penalizes tiny sample sizes so a 1-0 fluke never outranks an 18-2 proven combo.
 */
export function wilsonScoreLowerBound(
  wins: number,
  total: number,
  z = Z_SCORE_95,
): number {
  if (total <= 0 || wins <= 0) return 0;
  const clampedWins = Math.min(wins, total);
  const p = clampedWins / total;
  const z2 = z * z;
  const denom = 1 + z2 / total;
  const center = p + z2 / (2 * total);
  const margin = z * Math.sqrt((p * (1 - p) + z2 / (4 * total)) / total);
  return Math.max(0, (center - margin) / denom);
}

/**
 * Wilson Score Interval Upper Bound (useful for uncertainty bands in UI charts).
 */
export function wilsonScoreUpperBound(
  wins: number,
  total: number,
  z = Z_SCORE_95,
): number {
  if (total <= 0) return 0;
  const clampedWins = Math.max(0, Math.min(wins, total));
  const p = clampedWins / total;
  const z2 = z * z;
  const denom = 1 + z2 / total;
  const center = p + z2 / (2 * total);
  const margin = z * Math.sqrt((p * (1 - p) + z2 / (4 * total)) / total);
  return Math.min(1, (center + margin) / denom);
}
