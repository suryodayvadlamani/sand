import {
  AI_TASKS,
  CALL_TYPES,
  EFFORT_LEVELS,
  MAX_OUTPUT_TOKENS_LIMIT,
  MODEL_IDS,
  modelEnvNames,
  type CallType,
  type ModelSettings,
  type Price,
} from '@sanvad/ai';
import { z } from 'zod';

const MICRO_USD_PER_USD = 1_000_000;

/** Treats `KEY=` in an env file as unset. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional());

const positiveInt = (fallback: number) => z.coerce.number().int().positive().default(fallback);
/** Per call type overrides. Empty means the task's default in packages/ai/src/ai-tasks.ts. */
const modelVar = optional(z.string().min(1));
const effortVar = optional(z.enum(EFFORT_LEVELS));
const outputCapVar = optional(z.coerce.number().int().positive().max(MAX_OUTPUT_TOKENS_LIMIT));
type EnvNames = ReturnType<typeof modelEnvNames>;
type ModelEnvShape = Record<EnvNames['model'], typeof modelVar> &
  Record<EnvNames['effort'], typeof effortVar> &
  Record<EnvNames['maxOutputTokens'], typeof outputCapVar>;
const modelEnvShape = Object.fromEntries(
  CALL_TYPES.flatMap((callType) => {
    const names = modelEnvNames(callType);
    return [
      [names.model, modelVar],
      [names.effort, effortVar],
      [names.maxOutputTokens, outputCapVar],
    ];
  }),
) as ModelEnvShape;

/** Dollars per million tokens. Zero is allowed, for free tiers and local models. */
const priceVar = optional(z.coerce.number().nonnegative());

/** Providers reached through the OpenAI chat completions format. `custom` names its own address. */
const BASE_URLS = {
  gemini: 'https://generativelanguage.googleapis.com/v1beta/openai/',
  openai: 'https://api.openai.com/v1',
} as const;
const AI_PROVIDERS = ['simulated', 'anthropic', 'gemini', 'openai', 'custom'] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];
/** The one the privacy notice and the consent text name. Change those before adding another. */
const PRODUCTION_PROVIDER: AiProvider = 'anthropic';
/**
 * The caps in ai-tasks.ts are set for Claude. Other models can spend more of the
 * cap on thinking, which would cut answers short, so they get at least this much.
 */
const MIN_OUTPUT_TOKENS_ELSEWHERE = 8_000;

const usd = (fallback: number) =>
  z.coerce
    .number()
    .positive()
    .default(fallback)
    .transform((value) => Math.round(value * MICRO_USD_PER_USD));

export const baseEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'silent']).default('info'),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  AI_PROVIDER: z.enum(AI_PROVIDERS).default('simulated'),
  AI_MODEL: modelVar,
  AI_API_KEY: optional(z.string().min(1)),
  AI_BASE_URL: optional(z.url({ protocol: /^https?$/ })),
  AI_INPUT_PRICE_USD: priceVar,
  AI_OUTPUT_PRICE_USD: priceVar,
  ANTHROPIC_API_KEY: optional(z.string().min(1)),
  AI_USER_DAILY_LIMIT_USD: usd(1),
  AI_GLOBAL_DAILY_LIMIT_USD: usd(20),
  AI_EVALUATIONS_PER_MINUTE: positiveInt(10),
  ...modelEnvShape,
});
type BaseEnv = z.infer<typeof baseEnvSchema>;

/** Rules that span more than one variable. Shared by every process that reads the base set. */
export function checkBaseEnv(env: BaseEnv, ctx: z.RefinementCtx): void {
  const fail = (path: string, message: string) =>
    ctx.addIssue({ code: 'custom', path: [path], message });
  const provider = env.AI_PROVIDER;
  if (env.NODE_ENV === 'production' && provider !== PRODUCTION_PROVIDER) {
    fail(
      'AI_PROVIDER',
      provider === 'simulated'
        ? 'Simulated feedback must never reach production'
        : `Only ${PRODUCTION_PROVIDER} is allowed in production, because the privacy notice and consent text name it`,
    );
  }
  if ((env.AI_INPUT_PRICE_USD === undefined) !== (env.AI_OUTPUT_PRICE_USD === undefined)) {
    fail('AI_INPUT_PRICE_USD', 'Set AI_INPUT_PRICE_USD and AI_OUTPUT_PRICE_USD together');
  }
  if (provider === 'simulated') return;
  if (provider === 'anthropic') {
    if (!env.ANTHROPIC_API_KEY && !env.AI_API_KEY) {
      fail('ANTHROPIC_API_KEY', 'This or AI_API_KEY is required when AI_PROVIDER is anthropic');
    }
    const modelVars = ['AI_MODEL', ...CALL_TYPES.map((type) => modelEnvNames(type).model)] as const;
    for (const name of modelVars) {
      if (env[name] && !(MODEL_IDS as readonly string[]).includes(env[name])) {
        fail(name, `With AI_PROVIDER=anthropic, use one of ${MODEL_IDS.join(', ')}`);
      }
    }
  } else {
    if (!env.AI_API_KEY) fail('AI_API_KEY', `Required when AI_PROVIDER is ${provider}`);
    if (!env.AI_MODEL) fail('AI_MODEL', `Required when AI_PROVIDER is ${provider}`);
  }
  if (provider === 'custom' && !env.AI_BASE_URL) {
    fail('AI_BASE_URL', 'Required when AI_PROVIDER is custom');
  }
  // Ignoring it could send one provider's key to another provider's address.
  if (provider !== 'custom' && env.AI_BASE_URL) {
    fail('AI_BASE_URL', 'Only used when AI_PROVIDER is custom');
  }
}

export type BaseConfig = {
  environment: 'development' | 'test' | 'production';
  logLevel: string;
  databaseUrl: string;
  redisUrl: string;
  ai: {
    provider: AiProvider;
    apiKey: string | undefined;
    /** Where providers other than Anthropic are reached. */
    baseUrl: string | undefined;
    userDailyLimitMicroUsd: number;
    globalDailyLimitMicroUsd: number;
    callsPerMinute: number;
    models: Record<CallType, ModelSettings>;
  };
};

/** A flat price for the configured model. Cached input counts as ordinary input. */
function priceFrom({ AI_INPUT_PRICE_USD: input, AI_OUTPUT_PRICE_USD: output }: BaseEnv) {
  if (input === undefined || output === undefined) return {};
  const price: Price = { input, cacheRead: input, cacheWrite: input, output };
  return { price };
}

/** The task's entry in packages/ai/src/ai-tasks.ts, with any environment override on top. */
function modelSettingsFor(env: BaseEnv, callType: CallType): ModelSettings {
  const defaults: ModelSettings = AI_TASKS[callType].model;
  const names = modelEnvNames(callType);
  const tunedForClaude = env.AI_PROVIDER === 'anthropic' || env.AI_PROVIDER === 'simulated';
  const outputCap = tunedForClaude
    ? defaults.maxOutputTokens
    : Math.max(defaults.maxOutputTokens, MIN_OUTPUT_TOKENS_ELSEWHERE);
  return {
    model: env[names.model] ?? env.AI_MODEL ?? defaults.model,
    effort: env[names.effort] ?? defaults.effort,
    maxOutputTokens: env[names.maxOutputTokens] ?? outputCap,
    ...priceFrom(env),
  };
}

/** ANTHROPIC_API_KEY is only ever read for Anthropic, so it can't be sent anywhere else. */
function connectionFrom(env: BaseEnv): Pick<BaseConfig['ai'], 'provider' | 'apiKey' | 'baseUrl'> {
  const provider = env.AI_PROVIDER;
  if (provider === 'simulated') return { provider, apiKey: undefined, baseUrl: undefined };
  if (provider === 'anthropic') {
    return { provider, apiKey: env.ANTHROPIC_API_KEY ?? env.AI_API_KEY, baseUrl: undefined };
  }
  const baseUrl = provider === 'custom' ? env.AI_BASE_URL : BASE_URLS[provider];
  return { provider, apiKey: env.AI_API_KEY, baseUrl };
}

export function toBaseConfig(env: BaseEnv): BaseConfig {
  return {
    environment: env.NODE_ENV,
    logLevel: env.LOG_LEVEL,
    databaseUrl: env.DATABASE_URL,
    redisUrl: env.REDIS_URL,
    ai: {
      ...connectionFrom(env),
      userDailyLimitMicroUsd: env.AI_USER_DAILY_LIMIT_USD,
      globalDailyLimitMicroUsd: env.AI_GLOBAL_DAILY_LIMIT_USD,
      callsPerMinute: env.AI_EVALUATIONS_PER_MINUTE,
      models: Object.fromEntries(
        CALL_TYPES.map((callType) => [callType, modelSettingsFor(env, callType)]),
      ) as Record<CallType, ModelSettings>,
    },
  };
}

/** Parses environment variables, failing at startup with every problem named but no values shown. */
export function parseEnv<T extends z.ZodType>(schema: T, env: NodeJS.ProcessEnv): z.infer<T> {
  const result = schema.safeParse(env);
  if (result.success) return result.data;
  const problems = result.error.issues.map(
    (issue) => `  ${issue.path.join('.')}: ${issue.message}`,
  );
  throw new Error(`Invalid environment:\n${problems.join('\n')}`);
}

export const loadBaseConfig = (env: NodeJS.ProcessEnv): BaseConfig =>
  toBaseConfig(parseEnv(baseEnvSchema.superRefine(checkBaseEnv), env));
