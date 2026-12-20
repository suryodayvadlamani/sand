import { expo } from '@better-auth/expo';
import { passkey } from '@better-auth/passkey';
import { schema, type Database } from '@sanvad/db';
import type { AuditLog, Logger } from '@sanvad/server';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { emailOTP } from 'better-auth/plugins';
import type { ApiConfig } from '../config.js';
import type { Mailer } from './mailer.js';
import type { ProvisioningService } from './provisioning.service.js';

const DAY_SECONDS = 24 * 60 * 60;
/** The client address the API resolved itself. Any value sent by a client is overwritten. */
export const CLIENT_IP_HEADER = 'x-sanvad-client-ip';

export type AuthDependencies = {
  config: ApiConfig;
  db: Database;
  mailer: Mailer;
  provisioning: ProvisioningService;
  audit: AuditLog;
  logger: Logger;
};

export function createAuth({ config, db, mailer, provisioning, audit, logger }: AuthDependencies) {
  const [webOrigin = config.publicUrl] = config.webOrigins;
  return betterAuth({
    appName: 'Sanvad',
    baseURL: config.publicUrl,
    basePath: '/api/auth',
    secret: config.auth.secret,
    trustedOrigins: [...config.webOrigins, 'sanvad://'],
    telemetry: { enabled: false },
    // There are no passwords, so nothing may send reset or verification emails.
    disabledPaths: [
      '/sign-up/email',
      '/sign-in/email',
      '/request-password-reset',
      '/reset-password',
      '/forget-password/email-otp',
      '/email-otp/request-password-reset',
      '/email-otp/reset-password',
      '/email-otp/verify-email',
    ],
    // Per-IP and per-email limits live in Redis (see http/security.ts), shared by all instances.
    rateLimit: { enabled: false },
    logger: {
      level: 'error',
      log: (_level, message) => logger.error({ source: 'better-auth' }, message),
    },
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: {
        user: schema.users,
        session: schema.sessions,
        account: schema.accounts,
        verification: schema.verifications,
        passkey: schema.passkeys,
      },
    }),
    advanced: {
      cookiePrefix: 'sanvad',
      useSecureCookies: config.publicUrl.startsWith('https://'),
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax' },
      ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
      ...(config.auth.cookieDomain && {
        crossSubDomainCookies: { enabled: true, domain: config.auth.cookieDomain },
      }),
    },
    session: {
      expiresIn: 30 * DAY_SECONDS,
      updateAge: DAY_SECONDS,
      additionalFields: { activeOrganizationId: { type: 'string', required: false, input: false } },
    },
    user: {
      // Never settable through sign-up or profile updates.
      additionalFields: {
        role: { type: 'string', required: false, defaultValue: 'user', input: false },
      },
    },
    account: { encryptOAuthTokens: true },
    ...(config.auth.google && { socialProviders: { google: config.auth.google } }),
    databaseHooks: {
      user: {
        create: { after: (user) => audit.record({ action: 'auth.signed_up', actorId: user.id }) },
      },
      session: {
        create: {
          before: async (session) => {
            const { orgId } = await provisioning.ensure(session.userId);
            return { data: { ...session, activeOrganizationId: orgId } };
          },
          after: (session) => audit.record({ action: 'auth.signed_in', actorId: session.userId }),
        },
      },
    },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: 5 * 60,
        allowedAttempts: 3,
        storeOTP: 'hashed',
        sendVerificationOTP: ({ email, otp, type }) => {
          if (type !== 'sign-in') return Promise.resolve();
          // Not awaited: response time must not reveal whether an email was sent.
          void mailer.sendSignInCode(email, otp).catch((error: unknown) => {
            logger.error({ err: error, alert: 'mail_failed' }, 'Could not send a sign-in code');
          });
          return Promise.resolve();
        },
      }),
      passkey({ rpName: 'Sanvad', rpID: new URL(webOrigin).hostname, origin: webOrigin }),
      expo(),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
export const AUTH = Symbol('AUTH');
