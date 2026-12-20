import { z } from 'zod';

const origin = z.url().transform((url) => new URL(url).origin);

/** Treats `KEY=` in an env file as unset. */
const read = (value: string | undefined): string | undefined => (value === '' ? undefined : value);

/** Each value is named in full because Next replaces them at build time. */
export const env = z
  .object({
    apiUrl: origin.default('http://localhost:4000'),
    siteUrl: origin.default('http://localhost:3000'),
    googleSignIn: z.stringbool().default(false),
    supportEmail: z.email().optional(),
    sentryDsn: z.url().optional(),
  })
  .parse({
    apiUrl: read(process.env.NEXT_PUBLIC_API_URL),
    siteUrl: read(process.env.NEXT_PUBLIC_SITE_URL),
    googleSignIn: read(process.env.NEXT_PUBLIC_GOOGLE_SIGN_IN),
    supportEmail: read(process.env.NEXT_PUBLIC_SUPPORT_EMAIL),
    sentryDsn: read(process.env.NEXT_PUBLIC_SENTRY_DSN),
  });
