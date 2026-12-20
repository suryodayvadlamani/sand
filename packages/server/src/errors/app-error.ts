import type { ErrorBody, ErrorCode } from '@sanvad/contracts';

type Details = Pick<ErrorBody['error'], 'issues' | 'retryAfterSeconds'>;

/** An expected failure whose message is safe to show to the person using the app. */
export class AppError extends Error {
  override readonly name = 'AppError';

  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details: Details = {},
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}
