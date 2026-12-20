export const MODEL_IDS = ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'] as const;
export type ModelId = (typeof MODEL_IDS)[number];

export const CALL_TYPES = ['practice_feedback'] as const;
export type CallType = (typeof CALL_TYPES)[number];

export const EFFORT_LEVELS = ['low', 'medium', 'high'] as const;
export type Effort = (typeof EFFORT_LEVELS)[number];

export type ModelSettings = { model: ModelId; effort: Effort; maxOutputTokens: number };

/**
 * Defaults until the evaluation set picks a model per call type. The output cap
 * covers thinking as well as the visible answer.
 */
export const DEFAULT_MODEL_SETTINGS: Record<CallType, ModelSettings> = {
  practice_feedback: { model: 'claude-opus-5-5', effort: 'low', maxOutputTokens: 6_000 },
};

type Price = { input: number; cacheRead: number; cacheWrite: number; output: number };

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

export function costMicroUsd(model: string, usage: TokenUsage): number {
  const price = PRICES[model] ?? HIGHEST_PRICE;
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
  return costMicroUsd(settings.model, {
    inputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: Math.ceil(promptChars / MIN_CHARS_PER_TOKEN),
    outputTokens: settings.maxOutputTokens,
  });
}
