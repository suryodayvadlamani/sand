import { NextResponse, type NextRequest } from 'next/server';
import { env } from '@/lib/env';

const isDevelopment = process.env.NODE_ENV === 'development';

/** Only scripts carrying this request's nonce may run, which stops injected ones. */
function contentSecurityPolicy(nonce: string): string {
  const connect = [
    "'self'",
    env.apiUrl,
    env.sentryDsn && new URL(env.sentryDsn).origin,
    isDevelopment && 'ws:',
  ];
  const directives: Record<string, (string | false | undefined)[]> = {
    'default-src': ["'self'"],
    'script-src': [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      isDevelopment && "'unsafe-eval'",
    ],
    // The PDF reader runs in a worker. 'strict-dynamic' would otherwise block our own file.
    'worker-src': ["'self'"],
    'style-src': ["'self'", isDevelopment ? "'unsafe-inline'" : `'nonce-${nonce}'`],
    'style-src-attr': ["'unsafe-inline'"],
    'img-src': ["'self'", 'data:'],
    'font-src': ["'self'"],
    'connect-src': connect,
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.filter(Boolean).join(' ')}`)
    .join('; ');
}

export function proxy(request: NextRequest): NextResponse {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const policy = contentSecurityPolicy(nonce);
  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  headers.set('content-security-policy', policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('content-security-policy', policy);
  return response;
}

export const config = {
  matcher: [{ source: '/((?!_next/static|_next/image|icon.svg|robots.txt|sitemap.xml).*)' }],
};
