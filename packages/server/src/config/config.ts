import {
  DEFAULT_MODEL_SETTINGS,
  EFFORT_LEVELS,
  MODEL_IDS,
  type CallType,
  type ModelSettings,
} from '@sanvad/ai';
import { z } from 'zod';

const MICRO_USD_PER_USD = 1_000_000;

/** Treats `KEY=` in an env file as unset. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional());

const positiveInt = (fallback: number) => z.coerce.number().int().positive().default(fallback);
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
  AI_PRACTICE_FEEDBACK_MODEL: optional(z.enum(MODEL_IDS)),
  AI_PRACTICE_FEEDBACK_EFFORT: optional(z.enum(EFFORT_LEVELS)),
});

/** Rules that span more than one variable. Shared by every process that reads the base set. */
export function checkBaseEnv(env: z.infer<typeof baseEnvSchema>, ctx: z.RefinementCtx): void {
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

export function toBaseConfig(env: z.infer<typeof baseEnvSchema>): BaseConfig {
  const practice = DEFAULT_MODEL_SETTINGS.practice_feedback;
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
      models: {
        practice_feedback: {
          ...practice,
          model: env.AI_PRACTICE_FEEDBACK_MODEL ?? practice.model,
          effort: env.AI_PRACTICE_FEEDBACK_EFFORT ?? practice.effort,
        },
      },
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
