import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { AppError } from '../errors/app-error.js';
import { REDIS } from '../platform/tokens.js';

export type RateLimit = { name: string; max: number; windowSeconds: number };

/** Counts and sets the expiry in one step, so a crash can never leave a counter without one. */
const HIT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return { count, redis.call('TTL', KEYS[1]) }`;

@Injectable()
export class RateLimiter {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  /** Records one use and throws RATE_LIMITED once the limit for this window is passed. */
  async consume(limit: RateLimit, subject: string): Promise<void> {
    // The subject can be an email address, so Redis only ever holds its hash.
    const hash = createHash('sha256').update(subject).digest('base64url');
    const key = `rate:${limit.name}:${hash}`;
    const [count, ttl] = (await this.redis.eval(HIT, 1, key, limit.windowSeconds)) as [
      number,
      number,
    ];
    if (count > limit.max) {
      throw new AppError('RATE_LIMITED', 'Too many requests. Please wait a moment and try again.', {
        retryAfterSeconds: Math.max(ttl, 1),
      });
    }
  }
}
