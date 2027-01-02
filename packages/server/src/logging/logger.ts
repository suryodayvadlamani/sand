import type { LoggerService } from '@nestjs/common';
import { isSpanContextValid, trace } from '@opentelemetry/api';
import { pino, type DestinationStream, type Logger } from 'pino';

export type { Logger } from 'pino';

/** Field names that may hold personal data or secrets, at the top level or one level down. */
const SENSITIVE = [
  'email',
  'answer',
  'password',
  'otp',
  'token',
  'cookie',
  'authorization',
  'apiKey',
  'experienceSummary',
  'currentRole',
  'projects',
  'education',
  'resume',
  'jobDescription',
];

function traceFields(): Record<string, string> {
  const context = trace.getActiveSpan()?.spanContext();
  if (!context || !isSpanContextValid(context)) return {};
  return { trace_id: context.traceId, span_id: context.spanId };
}

export function createLogger(
  options: { service: string; level: string; pretty: boolean },
  destination?: DestinationStream,
): Logger {
  const settings = {
    level: options.level,
    base: { service: options.service },
    mixin: traceFields,
    redact: { paths: SENSITIVE.flatMap((field) => [field, `*.${field}`]), censor: '[redacted]' },
    ...(options.pretty && !destination && { transport: { target: 'pino-pretty' } }),
  };
  return destination ? pino(settings, destination) : pino(settings);
}

/** Sends Nest's own log lines through Pino so every line has the same shape. */
export class NestPinoLogger implements LoggerService {
  constructor(private readonly logger: Logger) {}

  log(message: unknown, ...context: unknown[]): void {
    this.write('debug', message, context);
  }
  warn(message: unknown, ...context: unknown[]): void {
    this.write('warn', message, context);
  }
  error(message: unknown, ...context: unknown[]): void {
    this.write('error', message, context);
  }

  private write(level: 'debug' | 'warn' | 'error', message: unknown, context: unknown[]): void {
    if (message instanceof Error) this.logger[level]({ err: message, context }, message.message);
    else this.logger[level]({ context }, String(message));
  }
}
