import type { DataExport, Me } from '@sanvad/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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
