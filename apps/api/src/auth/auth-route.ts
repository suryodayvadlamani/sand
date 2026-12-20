import type { Logger, RateLimiter } from '@sanvad/server';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { sendError } from '../http/error-response.js';
import { ZodPipe } from '../http/zod.pipe.js';
import { CLIENT_IP_HEADER, type Auth } from './auth.js';

const SEND_CODE_PATH = '/api/auth/email-otp/send-verification-otp';
const CODES_PER_EMAIL = { name: 'otp-email', max: 5, windowSeconds: 15 * 60 };
const sendCodeBody = new ZodPipe(z.object({ email: z.email(), type: z.literal('sign-in') }));

/** Copies request headers, replacing anything a client could forge about its address. */
export function toAuthHeaders(request: FastifyRequest): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers)) {
    if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(', ') : value);
  }
  headers.set(CLIENT_IP_HEADER, request.ip);
  return headers;
}

/** Mounts Better Auth, which handles web Request and Response objects, on Fastify. */
export function registerAuthRoutes(
  app: FastifyInstance,
  {
    auth,
    publicUrl,
    rateLimiter,
    logger,
  }: { auth: Auth; publicUrl: string; rateLimiter: RateLimiter; logger: Logger },
): void {
  app.route({
    method: ['GET', 'POST'],
    url: '/api/auth/*',
    // Checked here because Better Auth hides errors raised while it sends a code.
    preHandler: async (request, reply) => {
      if (new URL(request.url, publicUrl).pathname !== SEND_CODE_PATH) return;
      try {
        const { email } = sendCodeBody.transform(request.body);
        await rateLimiter.consume(CODES_PER_EMAIL, email.toLowerCase());
      } catch (thrown) {
        return sendError(request, reply, thrown, logger);
      }
    },
    handler: async (request, reply) => {
      const headers = toAuthHeaders(request);
      headers.delete('content-length');
      const response = await auth.handler(
        new Request(new URL(request.url, publicUrl), {
          method: request.method,
          headers,
          ...(request.body !== undefined &&
            request.body !== null && { body: JSON.stringify(request.body) }),
        }),
      );
      void reply.status(response.status);
      response.headers.forEach((value, name) => {
        if (name !== 'set-cookie') void reply.header(name, value);
      });
      const cookies = response.headers.getSetCookie();
      if (cookies.length > 0) void reply.header('set-cookie', cookies);
      return reply.send(await response.text());
    },
  });
}
