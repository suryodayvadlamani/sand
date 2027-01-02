import { costMicroUsd, type StructuredRequest, type TokenUsage } from '@sanvad/ai';
import OpenAI from 'openai';
import { zodResponseFormat } from 'openai/helpers/zod';
import type { AiProvider } from '../config/config.js';
import type { CompletionOptions, LlmClient, LlmCompletion } from './llm-client.js';

const REQUEST_TIMEOUT_MS = 60_000;
/** Free tiers allow few calls a minute, so a busy moment gets more tries than a paid key would. */
const MAX_RETRIES = 3;

type Provider = Exclude<AiProvider, 'anthropic' | 'simulated'>;

/**
 * Any provider that speaks the OpenAI chat completions format: OpenAI itself,
 * Gemini, and most others through a custom address.
 */
export class OpenAiCompatibleLlmClient implements LlmClient {
  private readonly client: OpenAI;
  private readonly provider: Provider;

  constructor(options: {
    provider: Provider;
    apiKey: string;
    baseUrl: string;
    fetch?: typeof fetch;
  }) {
    this.provider = options.provider;
    this.client = new OpenAI({
      apiKey: options.apiKey,
      baseURL: options.baseUrl,
      // Otherwise read from OPENAI_* variables and sent to whichever provider is configured.
      organization: null,
      project: null,
      timeout: REQUEST_TIMEOUT_MS,
      maxRetries: MAX_RETRIES,
      ...(options.fetch && { fetch: options.fetch }),
    });
  }

  async complete(
    request: StructuredRequest<unknown>,
    { settings, onText }: CompletionOptions,
  ): Promise<LlmCompletion> {
    const { maxOutputTokens, effort } = settings;
    const stream = await this.client.chat.completions.create({
      model: settings.model,
      stream: true,
      stream_options: { include_usage: true },
      // OpenAI's own models refuse the older name; many compatible servers know only that one.
      ...(this.provider === 'openai'
        ? { max_completion_tokens: maxOutputTokens }
        : // eslint-disable-next-line @typescript-eslint/no-deprecated -- still the common name elsewhere
          { max_tokens: maxOutputTokens }),
      // A custom provider's model may not think, and would reject the setting.
      ...(this.provider !== 'custom' && { reasoning_effort: effort }),
      response_format: zodResponseFormat(request.outputSchema, request.callType),
      messages: [
        { role: 'system', content: request.instructions },
        { role: 'user', content: `${request.stableContext}\n\n${request.input}` },
      ],
    });

    let { model } = settings;
    let text = '';
    let refused = false;
    let finishReason: string | null = null;
    let usage: OpenAI.CompletionUsage | null = null;
    for await (const chunk of stream) {
      if (chunk.model) model = chunk.model;
      if (chunk.usage) usage = chunk.usage;
      // The last chunk can carry usage alone.
      const choice = chunk.choices.at(0);
      if (!choice) continue;
      if (choice.delta.refusal) refused = true;
      finishReason = choice.finish_reason ?? finishReason;
      if (choice.delta.content) {
        text += choice.delta.content;
        onText(text);
      }
    }
    const tokens = toUsage(usage);
    return {
      model,
      text,
      outcome: outcomeOf(finishReason, refused),
      refusalCategory: null,
      usage: tokens,
      costMicroUsd: costMicroUsd(model, tokens, settings.price),
      simulated: false,
    };
  }
}

function outcomeOf(finishReason: string | null, refused: boolean): LlmCompletion['outcome'] {
  if (refused || finishReason === 'content_filter') return 'refused';
  return finishReason === 'length' ? 'truncated' : 'complete';
}

function toUsage(usage: OpenAI.CompletionUsage | null): TokenUsage {
  if (!usage) return { inputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0 };
  const cached = usage.prompt_tokens_details?.cached_tokens ?? 0;
  return {
    inputTokens: usage.prompt_tokens - cached,
    cacheReadTokens: cached,
    cacheWriteTokens: 0,
    // Gemini leaves thinking out of completion_tokens but counts it in the total.
    outputTokens: Math.max(usage.completion_tokens, usage.total_tokens - usage.prompt_tokens),
  };
}
