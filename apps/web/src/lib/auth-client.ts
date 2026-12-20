import { passkeyClient } from '@better-auth/passkey/client';
import { emailOTPClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import { errorBodySchema } from '@sanvad/contracts';
import { env } from '@/lib/env';

export const authClient = createAuthClient({
  baseURL: env.apiUrl,
  plugins: [emailOTPClient(), passkeyClient()],
});

/** Reads a message from either Better Auth's errors or the API's own error body. */
export function authErrorMessage(error: unknown): string {
  const own = errorBodySchema.safeParse(error);
  if (own.success) return own.data.error.message;
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return error.message;
  }
  return 'Something went wrong. Please try again.';
}
