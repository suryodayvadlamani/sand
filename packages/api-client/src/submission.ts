import type {
  Attempt,
  PartialFeedback,
  PracticeStreamEvent,
  SubmitAnswer,
} from '@sanvad/contracts';
import type { ApiClient } from './client.js';
import { ApiError, NetworkError } from './errors.js';

export type SubmissionUpdate =
  { status: 'waiting_for_network' } | { status: 'evaluating'; feedback: PartialFeedback };
export type SubmissionResult = { attempt: Attempt; creditBalance: number };
export type SubmissionRuntime = {
  wait: (ms: number) => Promise<void>;
  /** Resolves at once when online, otherwise when the connection returns. */
  untilOnline: () => Promise<void>;
  isOnline: () => boolean;
};

const MAX_TRIES = 6;
const RETRY_DELAY_MS = 2_000;

/**
 * Submits an answer and follows it to a result. If the connection drops it
 * sends the same submission id again: the server then returns the finished
 * result, or says it is still working. Either way the person is charged once.
 */
export async function followSubmission(
  client: Pick<ApiClient, 'submitAnswer'>,
  input: SubmitAnswer,
  onUpdate: (update: SubmissionUpdate) => void,
  runtime: SubmissionRuntime,
): Promise<SubmissionResult> {
  for (let attempt = 1; ; attempt += 1) {
    if (!runtime.isOnline()) {
      onUpdate({ status: 'waiting_for_network' });
      await runtime.untilOnline();
    }
    onUpdate({ status: 'evaluating', feedback: {} });
    try {
      return await readResult(client.submitAnswer(input), onUpdate);
    } catch (error) {
      const delay = retryDelay(error);
      if (delay === undefined || attempt >= MAX_TRIES) throw error;
      await runtime.wait(delay);
    }
  }
}

async function readResult(
  events: AsyncIterable<PracticeStreamEvent>,
  onUpdate: (update: SubmissionUpdate) => void,
): Promise<SubmissionResult> {
  for await (const event of events) {
    if (event.type === 'partial') onUpdate({ status: 'evaluating', feedback: event.feedback });
    if (event.type === 'completed')
      return { attempt: event.attempt, creditBalance: event.creditBalance };
    if (event.type === 'failed') throw new ApiError(event.error);
  }
  throw new NetworkError('The feedback stream ended early');
}

function retryDelay(error: unknown): number | undefined {
  if (error instanceof NetworkError) return RETRY_DELAY_MS;
  if (error instanceof ApiError && error.code === 'ATTEMPT_IN_PROGRESS') {
    return (error.retryAfterSeconds ?? 5) * 1_000;
  }
  return undefined;
}
