import {
  baseEnvSchema,
  checkBaseEnv,
  parseEnv,
  toBaseConfig,
  type BaseConfig,
} from '@sanvad/server';
import { z } from 'zod';

const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional());

const originList = z
  .string()
  .transform((value) =>
    value
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.url()).min(1))
  .transform((urls) => urls.map((url) => new URL(url).origin));

const apiEnvSchema = baseEnvSchema
  .extend({
    API_PORT: z.coerce.number().int().min(1).max(65_535).default(4_000),
    API_PUBLIC_URL: z.url().default('http://localhost:4000'),
    WEB_ORIGINS: originList.default(['http://localhost:3000']),
    AUTH_SECRET: z.string().min(32),
    /** Parent domain shared by web and API in production, such as `.sanvad.example`. */
    COOKIE_DOMAIN: optional(z.string().min(3)),
    /** Number of reverse proxies in front of the API. Zero means trust no forwarded headers. */
    TRUSTED_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
    GOOGLE_CLIENT_ID: optional(z.string().min(1)),
    GOOGLE_CLIENT_SECRET: optional(z.string().min(1)),
    SMTP_URL: optional(z.url({ protocol: /^smtps?$/ })),
    MAIL_FROM: z.string().default('Sanvad <no-reply@localhost>'),
  })
  .superRefine((env, ctx) => {
    checkBaseEnv(env, ctx);
    const fail = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (Boolean(env.GOOGLE_CLIENT_ID) !== Boolean(env.GOOGLE_CLIENT_SECRET)) {
      fail('GOOGLE_CLIENT_SECRET', 'Set both Google values or neither');
    }
    if (env.NODE_ENV !== 'production') return;
    if (!env.SMTP_URL) fail('SMTP_URL', 'Required in production to send sign-in codes');
    if (!env.API_PUBLIC_URL.startsWith('https://'))
      fail('API_PUBLIC_URL', 'Must use https in production');
    if (/replace|change-?me|example/i.test(env.AUTH_SECRET))
      fail('AUTH_SECRET', 'Still the example value');
  });

export type ApiConfig = BaseConfig & {
  port: number;
  publicUrl: string;
  webOrigins: string[];
  trustedProxyHops: number;
  auth: {
    secret: string;
    cookieDomain: string | undefined;
    google: { clientId: string; clientSecret: string } | undefined;
  };
  mail: { smtpUrl: string | undefined; from: string };
};

export function loadApiConfig(env: NodeJS.ProcessEnv): ApiConfig {
  const parsed = parseEnv(apiEnvSchema, env);
  const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret } = parsed;
  return {
    ...toBaseConfig(parsed),
    port: parsed.API_PORT,
    publicUrl: parsed.API_PUBLIC_URL,
    webOrigins: parsed.WEB_ORIGINS,
    trustedProxyHops: parsed.TRUSTED_PROXY_HOPS,
    auth: {
      secret: parsed.AUTH_SECRET,
      cookieDomain: parsed.COOKIE_DOMAIN,
      google: clientId && clientSecret ? { clientId, clientSecret } : undefined,
    },
    mail: { smtpUrl: parsed.SMTP_URL, from: parsed.MAIL_FROM },
  };
}
