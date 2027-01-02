import { schema } from '@sanvad/db';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { errorCode, Person, startApi, type TestApi } from './harness.js';

let api: TestApi;
beforeAll(async () => {
  api = await startApi();
});
afterAll(() => api.close());

describe('health and headers', () => {
  it('reports ready when the database and Redis answer', async () => {
    const response = await new Person(api).request('GET', '/health/ready');
    expect(response.json()).toEqual({ status: 'ok', checks: { database: true, redis: true } });
  });
  it('sends security headers', async () => {
    const { headers } = await new Person(api).request('GET', '/health/live');
    expect(headers['content-security-policy']).toContain("default-src 'none'");
    expect(headers).toMatchObject({ 'x-content-type-options': 'nosniff' });
    expect(headers).toHaveProperty('strict-transport-security');
  });
});

describe('access control', () => {
  it.each([
    ['GET', '/v1/me'],
    ['PUT', '/v1/profile'],
    ['POST', '/v1/consents'],
    ['GET', '/v1/credits'],
    ['POST', '/v1/credits/test-top-up'],
    ['GET', '/v1/practice/questions/next'],
    ['GET', '/v1/practice/attempts'],
    ['POST', '/v1/practice/attempts'],
    ['GET', '/v1/privacy/export'],
    ['DELETE', '/v1/privacy/account'],
    ['GET', '/v1/resumes'],
    ['POST', '/v1/resumes'],
    ['GET', '/v1/tailored-resumes'],
    ['GET', '/v1/roles'],
    ['POST', '/v1/roles'],
    ['GET', '/v1/coaching'],
    ['POST', '/v1/coaching'],
    ['GET', '/v1/interviews'],
    ['POST', '/v1/interviews'],
    ['GET', '/v1/usage'],
    ['GET', '/v1/admin/ai-usage'],
    ['GET', '/v1/admin/ai-usage/by-user'],
  ] as const)('%s %s needs a session', async (method, url) => {
    const response = await new Person(api).request(method, url);
    expect([response.statusCode, errorCode(response)]).toEqual([401, 'UNAUTHENTICATED']);
  });

  it('refuses writes from an unknown origin, including sign-in', async () => {
    const person = await new Person(api).signIn();
    for (const url of ['/v1/consents', '/api/auth/sign-out']) {
      const response = await person.request('POST', url, {}, { origin: 'https://evil.example' });
      expect(response.statusCode).toBe(403);
    }
  });

  it('never reflects an unknown origin in CORS headers', async () => {
    const response = await new Person(api).request('GET', '/health/live', undefined, {
      origin: 'https://evil.example',
    });
    expect(response.headers['access-control-allow-origin']).not.toBe('https://evil.example');
  });

  it('keeps admin data from ordinary people, who cannot promote themselves', async () => {
    const person = await new Person(api).signIn();
    await person.request('POST', '/api/auth/update-user', { role: 'admin' });
    expect((await person.request('GET', '/v1/admin/ai-usage')).statusCode).toBe(403);
  });

  it('shows usage to an admin and records the view', async () => {
    const person = await new Person(api).signIn();
    const [user] = await api.db
      .update(schema.users)
      .set({ role: 'admin' })
      .where(eq(schema.users.email, person.email))
      .returning();
    expect((await person.request('GET', '/v1/admin/ai-usage?days=1')).statusCode).toBe(200);
    const events = await api.db
      .select()
      .from(schema.auditEvents)
      .where(eq(schema.auditEvents.actorId, user!.id));
    expect(events.map((event) => event.action)).toContain('admin.ai_usage_viewed');
  });

  it('answers unknown routes and broken JSON with the shared error body', async () => {
    const person = new Person(api);
    expect(errorCode(await person.request('GET', '/v1/nope'))).toBe('NOT_FOUND');
    const signedIn = await person.signIn();
    const broken = await api.app.inject({
      method: 'POST',
      url: '/v1/consents',
      payload: '{oops',
      headers: {
        'content-type': 'application/json',
        cookie: signedIn.cookie,
        'x-forwarded-for': person.ip,
      },
    });
    expect([broken.statusCode, errorCode(broken)]).toEqual([400, 'VALIDATION_FAILED']);
  });
});

describe('sign-in', () => {
  it('creates an account with free credits once', async () => {
    const person = await new Person(api).signIn();
    expect(await person.balance()).toBe(10);
    await person.signIn();
    expect(await person.balance()).toBe(10);
  });

  it('sets an httpOnly, SameSite cookie', async () => {
    const person = new Person(api);
    const otp = await person.requestCode();
    const response = await person.request('POST', '/api/auth/sign-in/email-otp', {
      email: person.email,
      otp,
    });
    const session = response.cookies.find(({ name }) => name === 'sanvad.session_token');
    expect(session).toMatchObject({ httpOnly: true, sameSite: 'Lax' });
  });

  it('locks a code after three wrong guesses', async () => {
    const person = new Person(api);
    const otp = await person.requestCode();
    const wrong = otp === '000000' ? '111111' : '000000';
    for (let guess = 0; guess < 3; guess += 1) {
      await person.request('POST', '/api/auth/sign-in/email-otp', {
        email: person.email,
        otp: wrong,
      });
    }
    const response = await person.request('POST', '/api/auth/sign-in/email-otp', {
      email: person.email,
      otp,
    });
    expect(response.statusCode).toBeGreaterThanOrEqual(400);
  });

  it('stores codes hashed', async () => {
    const person = new Person(api);
    const otp = await person.requestCode();
    const rows = await api.db.select().from(schema.verifications);
    expect(rows.some((row) => row.value.startsWith(otp))).toBe(false);
  });

  it('limits codes per email even when the address changes', async () => {
    const email = `limited-${randomUUID()}@example.com`;
    const send = () =>
      new Person(api, email).request('POST', '/api/auth/email-otp/send-verification-otp', {
        email,
        type: 'sign-in',
      });
    for (let count = 0; count < 5; count += 1) expect((await send()).statusCode).toBe(200);
    expect((await send()).statusCode).toBe(429);
  });

  it.each(['/forget-password/email-otp', '/email-otp/request-password-reset', '/sign-up/email'])(
    'has no password route %s',
    async (path) => {
      const person = new Person(api);
      const response = await person.request('POST', `/api/auth${path}`, {
        email: person.email,
        password: 'long-password',
        name: 'x',
      });
      expect(response.statusCode).toBe(404);
    },
  );

  it('limits sign-in requests per address', async () => {
    const person = new Person(api);
    const statuses: number[] = [];
    for (let count = 0; count < 31; count += 1) {
      const response = await person.request('POST', '/api/auth/sign-in/email-otp', {
        email: person.email,
        otp: '123456',
      });
      statuses.push(response.statusCode);
    }
    expect(statuses.at(-1)).toBe(429);
  });

  it('keeps email addresses out of the logs', () => {
    expect(api.logs.join('')).not.toContain('@example.com');
  });
});
