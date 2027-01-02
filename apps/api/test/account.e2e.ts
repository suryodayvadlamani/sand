import type { Credits, DataExport, Me } from '@sanvad/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { Person, startApi, type TestApi } from './harness.js';

let api: TestApi;
beforeAll(async () => {
  api = await startApi();
});
afterAll(() => api.close());

const profile = {
  targetRole: 'Product manager',
  experienceLevel: 'mid',
  yearsOfExperience: 5,
  skills: ['SQL'],
  experienceSummary: '',
};

describe('profile', () => {
  it('saves and replaces the profile', async () => {
    const person = await new Person(api).signIn();
    expect((await person.request('GET', '/v1/me')).json<Me>().profile).toBeNull();
    await person.request('PUT', '/v1/profile', profile);
    await person.request('PUT', '/v1/profile', { ...profile, yearsOfExperience: 6 });
    expect((await person.request('GET', '/v1/me')).json<Me>().profile).toMatchObject({
      yearsOfExperience: 6,
    });
  });
  it('names each invalid field', async () => {
    const person = await new Person(api).signIn();
    const response = await person.request('PUT', '/v1/profile', {
      ...profile,
      yearsOfExperience: -1,
      userId: 'x',
    });
    expect(response.statusCode).toBe(400);
    expect(response.body).toContain('yearsOfExperience');
  });

  it('keeps newer fields when an older app saves without them', async () => {
    const person = await new Person(api).signIn();
    await person.request('PUT', '/v1/profile', { ...profile, projects: 'A chatbot' });
    await person.request('PUT', '/v1/profile', profile);
    expect((await person.request('GET', '/v1/me')).json<Me>().profile?.projects).toBe('A chatbot');
  });
});

describe('test credits', () => {
  it('adds credits once per request, only to the person asking', async () => {
    const [person, other] = [await new Person(api).signIn(), await new Person(api).signIn()];
    const payload = { requestId: randomUUID() };
    const first = await person.request('POST', '/v1/credits/test-top-up', payload);
    expect(first.json<Credits>()).toMatchObject({ balance: 20, testTopUpAvailable: true });
    await person.request('POST', '/v1/credits/test-top-up', payload);
    expect([await person.balance(), await other.balance()]).toEqual([20, 10]);
    await person.request('POST', '/v1/credits/test-top-up', { requestId: randomUUID() });
    expect(await person.balance()).toBe(30);
  });
  it('does not exist in production', async () => {
    const person = await new Person(api).signIn();
    const production = await startApi({
      NODE_ENV: 'production',
      AI_PROVIDER: 'anthropic',
      ANTHROPIC_API_KEY: 'unused-in-this-test',
      SMTP_URL: 'smtp://localhost:1',
      API_PUBLIC_URL: 'https://api.sanvad.test',
    });
    try {
      const { AccountController } = await import('../src/account/account.controller.js');
      const controller = production.app.get(AccountController, { strict: false });
      const { id: userId } = (await person.request('GET', '/v1/me')).json<Me>();
      const principal = { userId } as Parameters<typeof controller.addTestCredits>[0];
      expect((await controller.showCredits(principal)).testTopUpAvailable).toBe(false);
      await expect(
        controller.addTestCredits(principal, { requestId: randomUUID() }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      expect(await person.balance()).toBe(10);
    } finally {
      await production.close();
    }
  });
});

describe('privacy', () => {
  it('exports everything held about the person', async () => {
    const person = await (await new Person(api).signIn()).consent();
    await person.request('PUT', '/v1/profile', profile);
    await person.submit({ questionId: (await person.question()).id });
    const data = (await person.request('GET', '/v1/privacy/export')).json<DataExport>();
    expect(data.account.email).toBe(person.email);
    expect([data.attempts.length, data.consents.length, data.creditLedger.length]).toEqual([
      1, 1, 3,
    ]);
  });
  it('needs the right email to delete, then signs the person out', async () => {
    const person = await new Person(api).signIn();
    const remove = (confirmEmail: string) =>
      person.request('DELETE', '/v1/privacy/account', { confirmEmail });
    expect((await remove('wrong@example.com')).statusCode).toBe(400);
    expect((await remove(person.email)).statusCode).toBe(202);
    expect((await person.request('GET', '/v1/me')).statusCode).toBe(401);
  });
});
