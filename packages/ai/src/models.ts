export const MODEL_IDS = ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'] as const;
export type ModelId = (typeof MODEL_IDS)[number];

export const EFFORT_LEVELS = ['low', 'medium', 'high'] as const;
export type Effort = (typeof EFFORT_LEVELS)[number];

export type ModelSettings = {
  /** One of MODEL_IDS with Anthropic, or whatever name the configured provider uses. */
  model: string;
  effort: Effort;
  maxOutputTokens: number;
  /** Set when the configured provider's prices are known. Otherwise PRICES applies. */
  price?: Price;
};

/** Highest output cap the supported models accept on a streamed request. */
export const MAX_OUTPUT_TOKENS_LIMIT = 128_000;

/** US dollars per million tokens. */
export type Price = { input: number; cacheRead: number; cacheWrite: number; output: number };

/**
 * List prices in US dollars per million tokens, which is the same number as
 * micro-dollars per token. Cache writes use the five-minute cache rate.
 * Checked against Anthropic's price list in November 2026.
 */
const PRICES: Record<string, Price> = {
  'claude-opus-5-5': { input: 4, cacheRead: 0.2, cacheWrite: 5, output: 20 },
  'claude-sonnet-5-5': { input: 2, cacheRead: 0.1, cacheWrite: 2.5, output: 10 },
  'claude-haiku-5-5': { input: 0.1, cacheRead: 0.01, cacheWrite: 0.125, output: 0.5 },
  // Models the API may fall back to after a refusal.
  'claude-opus-5': { input: 5, cacheRead: 0.5, cacheWrite: 6.25, output: 25 },
  'claude-opus-4-8': { input: 5, cacheRead: 0.5, cacheWrite: 6.25, output: 25 },
  'claude-sonnet-5': { input: 2, cacheRead: 0.2, cacheWrite: 2.5, output: 10 },
};
/** Unknown models are charged at the highest known rate so limits err on the safe side. */
const HIGHEST_PRICE: Price = { input: 5, cacheRead: 0.5, cacheWrite: 6.25, output: 25 };

export type TokenUsage = {
  inputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  outputTokens: number;
};

/** Every token the call was billed for: uncached input, cache reads and writes, and output. */
export const totalTokens = (usage: TokenUsage): number =>
  usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens + usage.outputTokens;

export function costMicroUsd(
  model: string,
  usage: TokenUsage,
  price: Price = PRICES[model] ?? HIGHEST_PRICE,
): number {
  return Math.ceil(
    usage.inputTokens * price.input +
      usage.cacheReadTokens * price.cacheRead +
      usage.cacheWriteTokens * price.cacheWrite +
      usage.outputTokens * price.output,
  );
}

/** Deliberately low: Indian-language text uses far more tokens per character than English. */
const MIN_CHARS_PER_TOKEN = 1.5;

/** Upper estimate used to reserve budget before a call: nothing cached, full output. */
export function worstCaseCostMicroUsd(settings: ModelSettings, promptChars: number): number {
  const usage = {
    inputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: Math.ceil(promptChars / MIN_CHARS_PER_TOKEN),
    outputTokens: settings.maxOutputTokens,
  };
  return costMicroUsd(settings.model, usage, settings.price);
}
