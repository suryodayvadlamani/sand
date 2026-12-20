import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import { AppError, setHttpRoute, type Logger, type RateLimiter } from '@sanvad/server';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ApiConfig } from '../config.js';
import { sendError } from './error-response.js';

const API_LIMIT = { name: 'ip', max: 300, windowSeconds: 60 };
const AUTH_LIMIT = { name: 'ip-auth', max: 30, windowSeconds: 60 };
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const MOBILE_ORIGIN = 'sanvad://';

/** Headers, cross-origin rules, per-IP limits and access logs for every route, including sign-in. */
export async function registerSecurity(
  app: FastifyInstance,
  { config, rateLimiter, logger }: { config: ApiConfig; rateLimiter: RateLimiter; logger: Logger },
): Promise<void> {
  await app.register(helmet, {
    contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    crossOriginResourcePolicy: { policy: 'same-site' },
  });
  await app.register(cors, {
    origin: config.webOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['content-type', 'traceparent'],
    maxAge: 600,
  });

  app.addHook('onRequest', async (request, reply) => {
    setHttpRoute(request.routeOptions.url);
    void reply.header('x-request-id', request.id);
    void reply.header('cache-control', 'no-store');
    if (request.url.startsWith('/health')) return;
    try {
      assertTrustedOrigin(request, config.webOrigins);
      await rateLimiter.consume(API_LIMIT, request.ip);
      if (request.url.startsWith('/api/auth/') && request.method === 'POST') {
        await rateLimiter.consume(AUTH_LIMIT, request.ip);
      }
    } catch (thrown) {
      return sendError(request, reply, thrown, logger);
    }
  });

  app.addHook('onResponse', (request, reply, done) => {
    if (!request.url.startsWith('/health')) {
      logger.info(
        {
          requestId: request.id,
          method: request.method,
          route: request.routeOptions.url,
          status: reply.statusCode,
          durationMs: Math.round(reply.elapsedTime),
          userId: request.principal?.userId,
        },
        'request',
      );
    }
    done();
  });
}

/**
 * Second layer against cross-site request forgery, after SameSite cookies.
 * Browsers always send Origin with a cross-origin write, so a present but
 * unknown origin is refused. Native apps may send none.
 */
function assertTrustedOrigin(request: FastifyRequest, webOrigins: string[]): void {
  if (SAFE_METHODS.has(request.method)) return;
  const { origin } = request.headers;
  if (origin === undefined || webOrigins.includes(origin) || origin.startsWith(MOBILE_ORIGIN))
    return;
  throw new AppError('FORBIDDEN', 'This request came from an unknown site.');
}
