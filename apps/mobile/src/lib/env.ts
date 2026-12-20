import { z } from 'zod';

/** On a real phone, localhost is the phone itself: set EXPO_PUBLIC_API_URL to your computer's address. */
export const env = z.object({ apiUrl: z.url(), sentryDsn: z.url().optional() }).parse({
  apiUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000',
  sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
});
