import {
  AI_TASKS,
  CALL_TYPES,
  EFFORT_LEVELS,
  MAX_OUTPUT_TOKENS_LIMIT,
  MODEL_IDS,
  modelEnvNames,
  type CallType,
  type ModelSettings,
} from '@sanvad/ai';
import { z } from 'zod';

const MICRO_USD_PER_USD = 1_000_000;

/** Treats `KEY=` in an env file as unset. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional());

const positiveInt = (fallback: number) => z.coerce.number().int().positive().default(fallback);
/** Per call type overrides. Empty means the task's default in packages/ai/src/ai-tasks.ts. */
const modelVar = optional(z.enum(MODEL_IDS));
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
  AI_PROVIDER: z.enum(['anthropic', 'simulated']).default('simulated'),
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
  if (env.NODE_ENV === 'production' && env.AI_PROVIDER === 'simulated') {
    fail('AI_PROVIDER', 'Simulated feedback must never reach production');
  }
  if (env.AI_PROVIDER === 'anthropic' && !env.ANTHROPIC_API_KEY) {
    fail('ANTHROPIC_API_KEY', 'Required when AI_PROVIDER is anthropic');
  }
}

export type BaseConfig = {
  environment: 'development' | 'test' | 'production';
  logLevel: string;
  databaseUrl: string;
  redisUrl: string;
  ai: {
    provider: 'anthropic' | 'simulated';
    apiKey: string | undefined;
    userDailyLimitMicroUsd: number;
    globalDailyLimitMicroUsd: number;
    callsPerMinute: number;
    models: Record<CallType, ModelSettings>;
  };
};

/** The task's entry in packages/ai/src/ai-tasks.ts, with any environment override on top. */
function modelSettingsFor(env: BaseEnv, callType: CallType): ModelSettings {
  const defaults: ModelSettings = AI_TASKS[callType].model;
  const names = modelEnvNames(callType);
  return {
    model: env[names.model] ?? defaults.model,
    effort: env[names.effort] ?? defaults.effort,
    maxOutputTokens: env[names.maxOutputTokens] ?? defaults.maxOutputTokens,
  };
}

export function toBaseConfig(env: BaseEnv): BaseConfig {
  return {
    environment: env.NODE_ENV,
    logLevel: env.LOG_LEVEL,
    databaseUrl: env.DATABASE_URL,
    redisUrl: env.REDIS_URL,
    ai: {
      provider: env.AI_PROVIDER,
      apiKey: env.ANTHROPIC_API_KEY,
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
