import { z } from 'zod';

export const QUEUE_NAMES = { privacy: 'privacy', maintenance: 'maintenance' } as const;

export const deleteAccountJobSchema = z.strictObject({
  userId: z.string().min(1),
  trace: z.record(z.string(), z.string()),
});
export type DeleteAccountJob = z.infer<typeof deleteAccountJobSchema>;

export const JOB_NAMES = {
  deleteAccount: 'delete-account',
  recoverStaleAttempts: 'recover-stale-attempts',
  purgeExpiredVerifications: 'purge-expired-verifications',
} as const;
