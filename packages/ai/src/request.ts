import type { z } from 'zod';
import type { CallType } from './ai-tasks.js';

/** Provider-neutral description of one structured model call. */
export type StructuredRequest<Output> = {
  callType: CallType;
  /** Recorded with every call so quality and cost can be compared across prompt changes. */
  promptVersion: string;
  /** Fixed instructions. Must be identical on every call so the prompt cache can reuse them. */
  instructions: string;
  /** Context that repeats across a person's calls, such as their profile. Cached as well. */
  stableContext: string;
  /** The part that changes on every call. Always sent last. */
  input: string;
  outputSchema: z.ZodType<Output>;
};
