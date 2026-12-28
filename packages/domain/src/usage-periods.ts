/** Calendar periods that usage is totalled by. All of them are in UTC. */
export const USAGE_PERIODS = ['day', 'week', 'month'] as const;
export type UsagePeriod = (typeof USAGE_PERIODS)[number];

export const MAX_USAGE_PERIODS = 90;

/**
 * Start of the earliest of `count` whole periods that end with the current one.
 * Weeks start on Monday, matching Postgres `date_trunc('week', …)`.
 */
export function usagePeriodStart(period: UsagePeriod, count: number, now: Date): Date {
  if (!Number.isInteger(count) || count < 1 || count > MAX_USAGE_PERIODS) {
    throw new RangeError(`count must be a whole number from 1 to ${MAX_USAGE_PERIODS}`);
  }
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const back = count - 1;
  if (period === 'day') {
    start.setUTCDate(start.getUTCDate() - back);
  } else if (period === 'week') {
    const daysSinceMonday = (start.getUTCDay() + 6) % 7;
    start.setUTCDate(start.getUTCDate() - daysSinceMonday - 7 * back);
  } else {
    // Move to the 1st before changing month, so 31 March never rolls into May.
    start.setUTCDate(1);
    start.setUTCMonth(start.getUTCMonth() - back);
  }
  return start;
}
