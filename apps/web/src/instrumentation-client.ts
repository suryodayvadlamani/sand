import { ERROR_REPORT_COLLECTION } from '@sanvad/domain';
import * as Sentry from '@sentry/nextjs';
import { env } from '@/lib/env';

// Errors only. Session replay stays off because screens show personal answers.
if (env.sentryDsn)
  Sentry.init({ dsn: env.sentryDsn, tracesSampleRate: 0, dataCollection: ERROR_REPORT_COLLECTION });

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
