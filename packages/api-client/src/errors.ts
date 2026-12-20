import { errorBodySchema, type ErrorBody, type ErrorCode } from '@sanvad/contracts';

/** The API answered with a known error. `message` is safe to show. */
export class ApiError extends Error {
  override readonly name = 'ApiError';
  readonly code: ErrorCode;
  readonly requestId: string | undefined;
  readonly retryAfterSeconds: number | undefined;

  constructor(error: ErrorBody['error']) {
    super(error.message);
    this.code = error.code;
    this.requestId = error.requestId;
    this.retryAfterSeconds = error.retryAfterSeconds;
  }
}

/** The request or its answer was lost on the way. Safe to send again. */
export class NetworkError extends Error {
  override readonly name = 'NetworkError';
}

export async function toApiError(response: Response): Promise<ApiError> {
  const body = errorBodySchema.safeParse(await response.json().catch(() => undefined));
  if (body.success) return new ApiError(body.data.error);
  return new ApiError({ code: 'INTERNAL', message: 'Something went wrong. Please try again.' });
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof NetworkError)
    return 'We could not reach Sanvad. Check your connection and try again.';
  return 'Something went wrong. Please try again.';
}
