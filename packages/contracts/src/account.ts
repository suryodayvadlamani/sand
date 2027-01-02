import { LEDGER_KINDS, MAX_USAGE_PERIODS, USAGE_PERIODS } from '@sanvad/domain';
import { z } from 'zod';
import { coachingSessionSchema } from './coaching.js';
import { interviewSchema } from './interview.js';
import { attemptSchema } from './practice.js';
import { resumeSchema, tailoredResumeSchema, targetRoleSchema } from './preparation.js';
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
  .object({
    balance: z.number().int(),
    entries: z.array(ledgerEntrySchema),
    /** Whether this server lets people add free test credits. Never true in production. */
    testTopUpAvailable: z.boolean(),
  })
  .meta({ id: 'Credits' });
export type Credits = z.infer<typeof creditsSchema>;

/** Sending the same request id again adds nothing. */
export const testTopUpSchema = z.strictObject({ requestId: z.uuid() }).meta({ id: 'TestTopUp' });
export type TestTopUp = z.infer<typeof testTopUpSchema>;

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
    resumes: z.array(resumeSchema),
    targetRoles: z.array(targetRoleSchema),
    tailoredResumes: z.array(tailoredResumeSchema),
    interviews: z.array(interviewSchema),
    coachingSessions: z.array(coachingSessionSchema),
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
  /** Input, cached input and output together. */
  totalTokens: z.number().int(),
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

/** At most this many rows are returned; `truncated` says when more were left out. */
export const MAX_USER_USAGE_ROWS = 500;

export const aiUserUsageQuerySchema = z.strictObject({
  period: z.enum(USAGE_PERIODS).default('day'),
  /** How many periods to cover, counting the current one. */
  periods: z.coerce.number().int().min(1).max(MAX_USAGE_PERIODS).default(7),
  userId: z.string().min(1).max(64).optional(),
});
export type AiUserUsageQuery = z.infer<typeof aiUserUsageQuerySchema>;

export const aiUserUsageRowSchema = z.object({
  userId: z.string(),
  /** First day of the period, in UTC. */
  periodStart: z.iso.date(),
  calls: z.number().int(),
  inputTokens: z.number().int(),
  cachedInputTokens: z.number().int(),
  outputTokens: z.number().int(),
  totalTokens: z.number().int(),
  costMicroUsd: z.number().int(),
});
export const aiUserUsageSchema = z
  .object({
    period: z.enum(USAGE_PERIODS),
    periods: z.number().int(),
    since: z.iso.datetime(),
    rows: z.array(aiUserUsageRowSchema),
    truncated: z.boolean(),
  })
  .meta({ id: 'AiUserUsage' });
export type AiUserUsage = z.infer<typeof aiUserUsageSchema>;

/** The signed-in person's own usage. There is no user id: it always comes from the session. */
export const myUsageQuerySchema = aiUserUsageQuerySchema.omit({ userId: true });
export type MyUsageQuery = z.infer<typeof myUsageQuerySchema>;

const usageTotalsSchema = aiUserUsageRowSchema.omit({ userId: true, periodStart: true });
export const myUsageRowSchema = aiUserUsageRowSchema.omit({ userId: true });
export const myUsageSchema = z
  .object({
    period: z.enum(USAGE_PERIODS),
    periods: z.number().int(),
    since: z.iso.datetime(),
    rows: z.array(myUsageRowSchema),
    totals: usageTotalsSchema,
  })
  .meta({ id: 'MyUsage' });
export type MyUsage = z.infer<typeof myUsageSchema>;
