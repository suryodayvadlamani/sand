/**
 * Loaded with `node --import` before anything else, so HTTP, Postgres and Redis
 * are instrumented as they are imported. Exports only when an OTLP endpoint is
 * set; the vendor is chosen by that endpoint, not by code.
 */
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { ERROR_REPORT_COLLECTION } from '@sanvad/domain';
import * as Sentry from '@sentry/node';
import { scrubSentryEvent } from './scrub.js';

const sentryDsn = process.env.SENTRY_DSN;
if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    environment: process.env.NODE_ENV ?? 'development',
    // OpenTelemetry is configured below; Sentry is used for errors only.
    enableOpenTelemetrySetup: false,
    dataCollection: ERROR_REPORT_COLLECTION,
    beforeSend: scrubSentryEvent,
  });
}

if (process.env.OTEL_EXPORTER_OTLP_ENDPOINT) {
  // Containers set OTEL_SERVICE_NAME; under pnpm the package name tells the API and worker apart.
  const serviceName =
    process.env.OTEL_SERVICE_NAME ??
    process.env.npm_package_name?.replace('@', '').replace('/', '-');
  const sdk = new NodeSDK({
    ...(serviceName && { serviceName }),
    traceExporter: new OTLPTraceExporter(),
    metricReaders: [new PeriodicExportingMetricReader({ exporter: new OTLPMetricExporter() })],
    instrumentations: [
      getNodeAutoInstrumentations({
        '@opentelemetry/instrumentation-fs': { enabled: false },
        // Redis arguments can hold personal data, so only the command name is recorded.
        '@opentelemetry/instrumentation-ioredis': { dbStatementSerializer: (command) => command },
        '@opentelemetry/instrumentation-http': {
          ignoreIncomingRequestHook: (request) => request.url?.startsWith('/health') ?? false,
        },
      }),
    ],
  });
  sdk.start();
  const flush = (): void => void sdk.shutdown().catch(() => undefined);
  process.once('SIGTERM', flush);
  process.once('SIGINT', flush);
}
