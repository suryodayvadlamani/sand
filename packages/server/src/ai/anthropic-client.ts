import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { costMicroUsd, type StructuredRequest, type TokenUsage } from '@sanvad/ai';
import type { CompletionOptions, LlmClient, LlmCompletion } from './llm-client.js';

const REQUEST_TIMEOUT_MS = 60_000;
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
const CACHE = { type: 'ephemeral' } as const;

type UsageCounts = {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens: number | null;
  cache_creation_input_tokens: number | null;
};

export class AnthropicLlmClient implements LlmClient {
  private readonly client: Anthropic;

  constructor(options: { apiKey: string; fetch?: typeof fetch }) {
    this.client = new Anthropic({
      apiKey: options.apiKey,
      timeout: REQUEST_TIMEOUT_MS,
      maxRetries: 1,
      ...(options.fetch && { fetch: options.fetch }),
    });
  }

  async complete(
    request: StructuredRequest<unknown>,
    { settings, onText }: CompletionOptions,
  ): Promise<LlmCompletion> {
    const stream = this.client.beta.messages.stream({
      model: settings.model,
      max_tokens: settings.maxOutputTokens,
      output_config: {
        effort: settings.effort,
        format: outputFormat(request),
      },
      // Stable text first with a cache breakpoint after each part; the new answer goes last.
      system: [{ type: 'text', text: request.instructions, cache_control: CACHE }],
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: request.stableContext, cache_control: CACHE },
            { type: 'text', text: request.input },
          ],
        },
      ],
      // Haiku has no server-side fallback, so a declined request there stays declined.
      ...(settings.model !== 'claude-haiku-5-5' && {
        betas: [FALLBACK_BETA],
        fallbacks: 'default' as const,
      }),
    });
    stream.on('text', (_delta, snapshot) => onText(snapshot));
    const message = await stream.finalMessage();

    return {
      model: message.model,
      text: message.content.map((block) => (block.type === 'text' ? block.text : '')).join(''),
      outcome: outcomeOf(message.stop_reason),
      // stop_details is a union from SDK 1.25; only a refusal carries a category.
      refusalCategory:
        message.stop_details?.type === 'refusal' ? message.stop_details.category : null,
      usage: toUsage(message.usage),
      costMicroUsd: totalCost(message),
      simulated: false,
    };
  }
}

/**
 * Passes the schema without the SDK's automatic parsing. That parsing throws on
 * refused or cut-off answers, which would lose the usage we have to account for.
 */
function outputFormat(request: StructuredRequest<unknown>) {
  const { type, schema } = betaZodOutputFormat(request.outputSchema);
  return { type, schema };
}

function outcomeOf(stopReason: string | null): LlmCompletion['outcome'] {
  if (stopReason === 'refusal') return 'refused';
  return stopReason === 'max_tokens' ? 'truncated' : 'complete';
}

const toUsage = (usage: UsageCounts): TokenUsage => ({
  inputTokens: usage.input_tokens,
  cacheReadTokens: usage.cache_read_input_tokens ?? 0,
  cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
  outputTokens: usage.output_tokens,
});

/** After a fallback each attempt is billed at its own model's price, so price them one by one. */
function totalCost(message: Anthropic.Beta.BetaMessage): number {
  const attempts = message.usage.iterations?.filter(
    (entry) => entry.type === 'message' || entry.type === 'fallback_message',
  );
  if (!attempts?.length) return costMicroUsd(message.model, toUsage(message.usage));
  return attempts.reduce(
    (sum, attempt) => sum + costMicroUsd(attempt.model ?? message.model, toUsage(attempt)),
    0,
  );
}
