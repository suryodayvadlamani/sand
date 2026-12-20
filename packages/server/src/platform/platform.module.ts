import {
  Global,
  Inject,
  Module,
  type DynamicModule,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { connectDatabase, type DatabaseConnection } from '@sanvad/db';
import { Redis } from 'ioredis';
import type { BaseConfig } from '../config/config.js';
import type { Logger } from '../logging/logger.js';
import { CONFIG, DATABASE, LOGGER, REDIS } from './tokens.js';

const DATABASE_CONNECTION = Symbol('DATABASE_CONNECTION');

/** Connections and cross-cutting services every process needs. */
@Global()
@Module({})
export class PlatformModule implements OnApplicationShutdown {
  constructor(
    @Inject(DATABASE_CONNECTION) private readonly connection: DatabaseConnection,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  static forRoot(config: BaseConfig, logger: Logger): DynamicModule {
    return {
      module: PlatformModule,
      providers: [
        { provide: CONFIG, useValue: config },
        { provide: LOGGER, useValue: logger },
        {
          provide: DATABASE_CONNECTION,
          useFactory: () => connectDatabase({ url: config.databaseUrl }),
        },
        {
          provide: DATABASE,
          useFactory: (connection: DatabaseConnection) => connection.db,
          inject: [DATABASE_CONNECTION],
        },
        { provide: REDIS, useFactory: () => connectRedis(config.redisUrl, logger) },
      ],
      exports: [CONFIG, LOGGER, DATABASE, REDIS],
    };
  }

  async onApplicationShutdown(): Promise<void> {
    await this.redis.quit().catch(() => undefined);
    await this.connection.close();
  }
}

function connectRedis(url: string, logger: Logger): Redis {
  // BullMQ workers need unlimited retries per request; requests fail fast through the offline queue limit.
  const redis = new Redis(url, { maxRetriesPerRequest: 2, connectTimeout: 5_000 });
  redis.on('error', (error: Error) => logger.warn({ err: error }, 'Redis connection error'));
  return redis;
}
