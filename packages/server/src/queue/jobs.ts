import { z } from 'zod';

export const QUEUE_NAMES = {
  privacy: 'privacy',
  maintenance: 'maintenance',
  interviews: 'interviews',
} as const;

export const deleteAccountJobSchema = z.strictObject({
  userId: z.string().min(1),
  trace: z.record(z.string(), z.string()),
});
export type DeleteAccountJob = z.infer<typeof deleteAccountJobSchema>;

export const scoreInterviewJobSchema = z.strictObject({
  interviewId: z.uuid(),
  trace: z.record(z.string(), z.string()),
});
export type ScoreInterviewJob = z.infer<typeof scoreInterviewJobSchema>;

export const JOB_NAMES = {
  deleteAccount: 'delete-account',
  scoreInterview: 'score-interview',
  recoverStaleAttempts: 'recover-stale-attempts',
  recoverStaleInterviews: 'recover-stale-interviews',
  purgeExpiredVerifications: 'purge-expired-verifications',
} as const;
