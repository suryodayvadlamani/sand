import { HttpException } from '@nestjs/common';
import type { ErrorBody, ErrorCode } from '@sanvad/contracts';
import { AppError, type Logger } from '@sanvad/server';
import * as Sentry from '@sentry/node';
import type { FastifyReply, FastifyRequest } from 'fastify';

const STATUS: Record<ErrorCode, number> = {
  VALIDATION_FAILED: 400,
  UNAUTHENTICATED: 401,
  INSUFFICIENT_CREDITS: 402,
  FORBIDDEN: 403,
  CONSENT_REQUIRED: 403,
  NOT_FOUND: 404,
  IDEMPOTENCY_CONFLICT: 409,
  ATTEMPT_IN_PROGRESS: 409,
  PAYLOAD_TOO_LARGE: 413,
  AI_DECLINED: 422,
  RATE_LIMITED: 429,
  DAILY_LIMIT_REACHED: 429,
  INTERNAL: 500,
  AI_PAUSED: 503,
  AI_UNAVAILABLE: 503,
};

const FROM_HTTP_STATUS: Partial<Record<number, { code: ErrorCode; message: string }>> = {
  400: { code: 'VALIDATION_FAILED', message: 'The request could not be read.' },
  404: { code: 'NOT_FOUND', message: 'Not found.' },
  413: { code: 'PAYLOAD_TOO_LARGE', message: 'The request is too large.' },
  415: { code: 'VALIDATION_FAILED', message: 'Unsupported content type.' },
};

/** Turns any thrown value into an AppError, hiding the details of unexpected ones. */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  const known = FROM_HTTP_STATUS[httpStatusOf(error) ?? 500];
  return known
    ? new AppError(known.code, known.message)
    : new AppError(
        'INTERNAL',
        'Something went wrong on our side. Please try again.',
        {},
        { cause: error },
      );
}

export const toErrorBody = (error: AppError, requestId: string): ErrorBody => ({
  error: { code: error.code, message: error.message, requestId, ...error.details },
});

const statusFor = (error: AppError): number => STATUS[error.code];

/** The one place a failed request is logged, reported and answered. */
export function sendError(
  request: FastifyRequest,
  reply: FastifyReply,
  thrown: unknown,
  logger: Logger,
): FastifyReply {
  const error = toAppError(thrown);
  if (error.code === 'INTERNAL') {
    logger.error({ err: thrown, requestId: request.id }, 'Unhandled request error');
    Sentry.captureException(thrown);
  }
  const { retryAfterSeconds } = error.details;
  if (retryAfterSeconds) void reply.header('retry-after', retryAfterSeconds);
  return reply.status(statusFor(error)).send(toErrorBody(error, request.id));
}

function httpStatusOf(error: unknown): number | undefined {
  if (error instanceof HttpException) return error.getStatus();
  // Fastify reports malformed bodies and size limits with a numeric statusCode.
  if (error instanceof Error && 'statusCode' in error && typeof error.statusCode === 'number')
    return error.statusCode;
  return undefined;
}
