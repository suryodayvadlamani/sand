import type { LedgerEntry } from '@sanvad/contracts';
import type { schema } from '@sanvad/db';

export const toLedgerEntry = (row: typeof schema.creditLedger.$inferSelect): LedgerEntry => ({
  id: row.id,
  kind: row.kind,
  amount: row.amount,
  reason: row.reason,
  createdAt: row.createdAt.toISOString(),
});
