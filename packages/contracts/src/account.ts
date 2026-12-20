import { LEDGER_KINDS } from '@sanvad/domain';
import { z } from 'zod';
import { attemptSchema } from './practice.js';
import { consentSchema, profileSchema } from './profile.js';

export const ledgerEntrySchema = z
  .object({
    id: z.uuid(),
    kind: z.enum(LEDGER_KINDS),
    amount: z.number().int(),
    reason: z.string(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'LedgerEntry' });
export type LedgerEntry = z.infer<typeof ledgerEntrySchema>;

export const creditsSchema = z
  .object({ balance: z.number().int(), entries: z.array(ledgerEntrySchema) })
  .meta({ id: 'Credits' });
export type Credits = z.infer<typeof creditsSchema>;

export const dataExportSchema = z
  .object({
    exportedAt: z.iso.datetime(),
    account: z.object({
      id: z.string(),
      name: z.string(),
      email: z.string(),
      createdAt: z.iso.datetime(),
    }),
    profile: profileSchema.nullable(),
    consents: z.array(consentSchema),
    attempts: z.array(attemptSchema),
    creditLedger: z.array(ledgerEntrySchema),
  })
  .meta({ id: 'DataExport' });
export type DataExport = z.infer<typeof dataExportSchema>;

export const deleteAccountSchema = z
  .strictObject({ confirmEmail: z.email() })
  .meta({ id: 'DeleteAccount' });
export type DeleteAccount = z.infer<typeof deleteAccountSchema>;

export const acceptedSchema = z.object({ status: z.literal('accepted') }).meta({ id: 'Accepted' });

export const aiUsageQuerySchema = z.strictObject({
  days: z.coerce.number().int().min(1).max(90).default(7),
});
export type AiUsageQuery = z.infer<typeof aiUsageQuerySchema>;

export const aiUsageRowSchema = z.object({
  callType: z.string(),
  model: z.string(),
  calls: z.number().int(),
  failures: z.number().int(),
  refusals: z.number().int(),
  inputTokens: z.number().int(),
  cachedInputTokens: z.number().int(),
  outputTokens: z.number().int(),
  costMicroUsd: z.number().int(),
  averageLatencyMs: z.number().int(),
});
export const aiUsageSchema = z
  .object({
    days: z.number().int(),
    rows: z.array(aiUsageRowSchema),
    evaluatedAnswers: z.number().int(),
    activeUsers: z.number().int(),
    totalCostMicroUsd: z.number().int(),
  })
  .meta({ id: 'AiUsage' });
export type AiUsage = z.infer<typeof aiUsageSchema>;
