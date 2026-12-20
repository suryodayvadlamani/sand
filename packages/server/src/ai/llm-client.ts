import type { ModelSettings, StructuredRequest, TokenUsage } from '@sanvad/ai';

export type LlmCompletion = {
  /** Model that produced the answer; differs from the requested one after a fallback. */
  model: string;
  text: string;
  outcome: 'complete' | 'refused' | 'truncated';
  refusalCategory: string | null;
  usage: TokenUsage;
  costMicroUsd: number;
  simulated: boolean;
};

export type CompletionOptions = {
  settings: ModelSettings;
  /** Receives the whole text so far each time more arrives. */
  onText: (snapshot: string) => void;
};

/** Port for a model provider. Only this module's adapters know about a vendor SDK. */
export interface LlmClient {
  complete(request: StructuredRequest<unknown>, options: CompletionOptions): Promise<LlmCompletion>;
}

export const LLM_CLIENT = Symbol('LLM_CLIENT');
