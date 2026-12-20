import type { ErrorEvent } from '@sentry/node';

/** Error reports must never carry request bodies, cookies or the person's identity beyond an id. */
export function scrubSentryEvent(event: ErrorEvent): ErrorEvent {
  const { request, user, ...rest } = event;
  return {
    ...rest,
    ...(request?.method && { request: { method: request.method } }),
    ...(user?.id !== undefined && { user: { id: user.id } }),
  };
}
