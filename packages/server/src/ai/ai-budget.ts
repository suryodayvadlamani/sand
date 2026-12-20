import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import type { BaseConfig } from '../config/config.js';
import { AppError } from '../errors/app-error.js';
import type { Logger } from '../logging/logger.js';
import { CONFIG, LOGGER, REDIS } from '../platform/tokens.js';

const KEY_TTL_SECONDS = 2 * 24 * 60 * 60;

/** Checks both ceilings and reserves against both in one step. Returns 1 or 2 for the limit hit. */
const RESERVE = `
local cost = tonumber(ARGV[1])
if tonumber(redis.call('GET', KEYS[1]) or '0') + cost > tonumber(ARGV[2]) then return 1 end
if tonumber(redis.call('GET', KEYS[2]) or '0') + cost > tonumber(ARGV[3]) then return 2 end
for _, key in ipairs(KEYS) do
  redis.call('INCRBY', key, cost)
  redis.call('EXPIRE', key, ARGV[4])
end
return 0`;
const USER_LIMIT_HIT = 1;
const GLOBAL_LIMIT_HIT = 2;

export type BudgetHold = { keys: readonly [string, string]; heldMicroUsd: number };

/**
 * Daily spend ceilings per person and for the whole product. The worst-case cost
 * is held before a call and corrected to the real cost afterwards, so many calls
 * at once can't slip past a limit.
 */
@Injectable()
export class AiBudget {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(CONFIG) private readonly config: BaseConfig,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  async hold(userId: string, worstCaseMicroUsd: number): Promise<BudgetHold> {
    const day = new Date().toISOString().slice(0, 10);
    const keys = [`ai-spend:${day}:user:${userId}`, `ai-spend:${day}:all`] as const;
    const { userDailyLimitMicroUsd, globalDailyLimitMicroUsd } = this.config.ai;
    const result = await this.redis.eval(
      RESERVE,
      2,
      ...keys,
      worstCaseMicroUsd,
      userDailyLimitMicroUsd,
      globalDailyLimitMicroUsd,
      KEY_TTL_SECONDS,
    );
    if (result === USER_LIMIT_HIT) {
      throw new AppError(
        'DAILY_LIMIT_REACHED',
        'You have reached today’s practice limit. It resets at midnight UTC.',
      );
    }
    if (result === GLOBAL_LIMIT_HIT) {
      this.logger.error(
        { alert: 'ai_global_budget' },
        'Global daily AI budget reached; AI features are paused',
      );
      throw new AppError('AI_PAUSED', 'Feedback is paused for now. Please try again tomorrow.');
    }
    return { keys, heldMicroUsd: worstCaseMicroUsd };
  }

  async settle(hold: BudgetHold, actualMicroUsd: number): Promise<void> {
    const correction = actualMicroUsd - hold.heldMicroUsd;
    const pipeline = this.redis.multi();
    for (const key of hold.keys) pipeline.incrby(key, correction);
    await pipeline.exec();
  }
}
