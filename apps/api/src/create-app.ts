import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { NestPinoLogger, RateLimiter, type Logger } from '@sanvad/server';
import { randomUUID } from 'node:crypto';
import { AppModule } from './app.module.js';
import { registerAuthRoutes } from './auth/auth-route.js';
import { AUTH, type Auth } from './auth/auth.js';
import type { ApiConfig } from './config.js';
import { registerSecurity } from './http/security.js';

/** Room for the longest job description or resume in a script that takes three bytes a letter. */
const BODY_LIMIT_BYTES = 96 * 1_024;

/** Builds the API without listening, so tests run the same application as production. */
export async function createApp(
  config: ApiConfig,
  logger: Logger,
): Promise<NestFastifyApplication> {
  const adapter = new FastifyAdapter({
    bodyLimit: BODY_LIMIT_BYTES,
    trustProxy: (_address, hop) => hop < config.trustedProxyHops,
    // Always our own id: one supplied by a client could forge log entries.
    requestIdHeader: false,
    genReqId: () => randomUUID(),
  });
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule.forRoot(config, logger),
    adapter,
    {
      logger: new NestPinoLogger(logger),
      abortOnError: false,
    },
  );
  app.enableShutdownHooks();
  const fastify = adapter.getInstance();
  const rateLimiter = app.get(RateLimiter);
  await registerSecurity(fastify, { config, logger, rateLimiter });
  registerAuthRoutes(fastify, {
    auth: app.get<Auth>(AUTH),
    publicUrl: config.publicUrl,
    rateLimiter,
    logger,
  });
  return app;
}
