export const LEDGER_KINDS = ['grant', 'reserve', 'commit', 'release', 'refund'] as const;
export type LedgerKind = (typeof LEDGER_KINDS)[number];

/** One credit buys one evaluated answer. */
export const EVALUATION_COST_CREDITS = 1;
/** Free credits each new account receives, enough to judge the product. */
export const SIGNUP_GRANT_CREDITS = 10;
/** Credits each press of the test button adds. The API refuses it in production. */
export const TEST_TOP_UP_CREDITS = 10;

/**
 * Signed effect of a ledger entry on the balance. A reservation already took
 * the credits, so committing it records the spend without moving the balance.
 */
export function ledgerAmount(kind: LedgerKind, credits: number): number {
  if (!Number.isInteger(credits) || credits <= 0) {
    throw new RangeError('Credits must be a positive whole number');
  }
  switch (kind) {
    case 'grant':
    case 'release':
    case 'refund':
      return credits;
    case 'reserve':
      return -credits;
    case 'commit':
      return 0;
  }
}

export const canAfford = (balance: number, cost: number): boolean => balance >= cost;

type Movement = { kind: LedgerKind; amount: number };

/**
 * Entries that moved the balance, each with the balance it left behind.
 * Expects the newest entry first, as the ledger is read.
 */
export function creditActivity<T extends Movement>(
  balance: number,
  newestFirst: readonly T[],
): (T & { balanceAfter: number })[] {
  let balanceAfter = balance;
  return newestFirst
    .map((entry) => {
      const shown = { ...entry, balanceAfter };
      balanceAfter -= entry.amount;
      return shown;
    })
    .filter(({ amount }) => amount !== 0);
}
