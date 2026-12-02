/**
 * Variant interface (provisional Variant A).
 * Variant A: grievances with amount strictly over 25 lakh (2,500,000) start at Level 2.
 */

export const ACTIVE_VARIANT = 'A';
export const VARIANT_A_THRESHOLD = 2500000;

/**
 * Determine the starting level for a newly submitted grievance.
 * @param {{ amount: number | string | null | undefined }} params
 * @returns {1 | 2}
 */
export function determineInitialLevel({ amount }) {
  if (amount == null || amount === '') {
    return 1;
  }
  const numericAmount = Number(amount);
  if (Number.isFinite(numericAmount) && numericAmount > VARIANT_A_THRESHOLD) {
    return 2;
  }
  return 1;
}

/**
 * Return the next escalation level, or null when already at Level 3.
 * @param {{ currentLevel: number }} params
 * @returns {number | null}
 */
export function getNextEscalationLevel({ currentLevel }) {
  if (currentLevel < 3) {
    return currentLevel + 1;
  }
  return null;
}
