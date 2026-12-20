import { z } from 'zod';

/** Stable, machine-readable error codes. Clients branch on these, never on messages. */
export const errorCodeSchema = z.enum([
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONSENT_REQUIRED',
  'INSUFFICIENT_CREDITS',
  'RATE_LIMITED',
  'DAILY_LIMIT_REACHED',
  'AI_PAUSED',
  'AI_UNAVAILABLE',
  'AI_DECLINED',
  'IDEMPOTENCY_CONFLICT',
  'ATTEMPT_IN_PROGRESS',
  'PAYLOAD_TOO_LARGE',
  'INTERNAL',
]);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

export const errorBodySchema = z
  .object({
    error: z.object({
      code: errorCodeSchema,
      message: z.string(),
      requestId: z.string().optional(),
      retryAfterSeconds: z.number().int().positive().optional(),
      issues: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
    }),
  })
  .meta({ id: 'ErrorBody' });
export type ErrorBody = z.infer<typeof errorBodySchema>;
