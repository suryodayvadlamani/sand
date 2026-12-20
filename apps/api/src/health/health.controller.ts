import { Controller, Get, Inject, Res } from '@nestjs/common';
import type { Database } from '@sanvad/db';
import { DATABASE, REDIS } from '@sanvad/server';
import { sql } from 'drizzle-orm';
import type { FastifyReply } from 'fastify';
import type { Redis } from 'ioredis';
import { Public } from '../http/principal.js';

const CHECK_TIMEOUT_MS = 2_000;

@Controller('health')
@Public()
export class HealthController {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  /** The process is up. Must not depend on anything else, or an outage would cause restarts. */
  @Get('live')
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  /** The process can serve traffic. Queues live in Redis, so its check covers them. */
  @Get('ready')
  async ready(@Res() reply: FastifyReply): Promise<void> {
    const [database, redis] = await Promise.all([
      passes(this.db.execute(sql`select 1`)),
      passes(this.redis.ping()),
    ]);
    const ready = database && redis;
    void reply
      .status(ready ? 200 : 503)
      .send({ status: ready ? 'ok' : 'unavailable', checks: { database, redis } });
  }
}

async function passes(check: Promise<unknown>): Promise<boolean> {
  const timeout = new Promise<boolean>((resolve) => {
    setTimeout(() => resolve(false), CHECK_TIMEOUT_MS).unref();
  });
  return Promise.race([
    check.then(
      () => true,
      () => false,
    ),
    timeout,
  ]);
}
