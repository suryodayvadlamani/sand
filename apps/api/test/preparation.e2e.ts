import type { DataExport, ProfileDraft, Resume, TargetRole } from '@sanvad/contracts';
import { PREPARATION_LIMITS } from '@sanvad/domain';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { errorCode, Person, startApi, type TestApi } from './harness.js';

let api: TestApi;
beforeAll(async () => {
  api = await startApi();
});
afterAll(() => api.close());

const RESUME =
  'PRIVATE-RESUME Product manager with 8 years of experience in payments. Skills: SQL, roadmapping.';
const profile = {
  targetRole: 'Product manager',
  experienceLevel: 'senior',
  yearsOfExperience: 8,
  skills: ['SQL'],
  experienceSummary: '',
};
const ROLE = {
  title: 'Senior PM',
  jobDescription: 'PRIVATE-JOB Own payments.',
  interviewDate: null,
};

async function ready(): Promise<Person> {
  const person = await (await new Person(api).signIn()).consent();
  await person.request('PUT', '/v1/profile', profile);
  return person;
}
const addResume = async (person: Person) =>
  (await person.request('POST', '/v1/resumes', { title: 'Mine', text: RESUME })).json<Resume>();
const addRole = async (person: Person) =>
  (await person.request('POST', '/v1/roles', ROLE)).json<TargetRole>();

describe('resumes', () => {
  it('saves a resume and reads profile details from it without saving them', async () => {
    const person = await (await new Person(api).signIn()).consent();
    const { id } = await addResume(person);
    const response = await person.request('POST', `/v1/resumes/${id}/profile-draft`);
    expect(response.json<ProfileDraft>()).toMatchObject({
      yearsOfExperience: 8,
      skills: ['SQL', 'Roadmapping'],
      simulated: true,
    });
    expect((await person.request('GET', '/v1/me')).json()).toMatchObject({ profile: null });
  });
  it('needs consent before a resume is read', async () => {
    const person = await new Person(api).signIn();
    const { id } = await addResume(person);
    const response = await person.request('POST', `/v1/resumes/${id}/profile-draft`);
    expect(errorCode(response)).toBe('CONSENT_REQUIRED');
  });
  it('stops at the limit', async () => {
    const person = await new Person(api).signIn();
    for (let count = 0; count < PREPARATION_LIMITS.maxResumes; count += 1) await addResume(person);
    const response = await person.request('POST', '/v1/resumes', { title: 'Extra', text: RESUME });
    expect(response.statusCode).toBe(400);
  });
});

describe('roles', () => {
  it('creates a plan, keeps ticked tasks and charges no credits', async () => {
    const person = await ready();
    const balance = await person.balance();
    const role = await addRole(person);
    expect(role).toMatchObject({ title: 'Senior PM', matchPercent: 50 });
    expect(role.plan.map(({ week }) => week)).toEqual([1, 2, 3, 4]);
    const task = role.plan[1]?.tasks[0];
    const url = `/v1/roles/${role.id}/tasks/${task?.id}`;
    expect((await person.request('PUT', url, { done: true })).statusCode).toBe(204);
    const saved = (await person.request('GET', `/v1/roles/${role.id}`)).json<TargetRole>();
    expect(saved.plan[1]?.tasks[0]).toEqual({ ...task, done: true });
    expect(await person.balance()).toBe(balance);
  });
  it('needs consent and a profile', async () => {
    const person = await new Person(api).signIn();
    expect(errorCode(await person.request('POST', '/v1/roles', ROLE))).toBe('CONSENT_REQUIRED');
    await person.consent();
    expect(errorCode(await person.request('POST', '/v1/roles', ROLE))).toBe('VALIDATION_FAILED');
  });
  it('deletes a role with its plan', async () => {
    const person = await ready();
    const { id } = await addRole(person);
    expect((await person.request('DELETE', `/v1/roles/${id}`)).statusCode).toBe(204);
    expect((await person.request('GET', `/v1/roles/${id}`)).statusCode).toBe(404);
  });
});

describe('privacy of preparation data', () => {
  it('hides one person’s resumes and roles from everyone else', async () => {
    const [owner, other] = [await ready(), await ready()];
    const resume = await addResume(owner);
    const role = await addRole(owner);
    const task = role.plan[0]?.tasks[0]?.id ?? randomUUID();
    for (const [method, url, body] of [
      ['POST', `/v1/resumes/${resume.id}/profile-draft`, undefined],
      ['DELETE', `/v1/resumes/${resume.id}`, undefined],
      ['GET', `/v1/roles/${role.id}`, undefined],
      ['DELETE', `/v1/roles/${role.id}`, undefined],
      ['PUT', `/v1/roles/${role.id}/tasks/${task}`, { done: true }],
    ] as const) {
      expect((await other.request(method, url, body)).statusCode).toBe(404);
    }
    expect((await other.request('GET', '/v1/resumes')).json()).toEqual({ items: [] });
    expect((await other.request('GET', '/v1/roles')).json()).toEqual({ items: [] });
  });
  it('exports both and never logs their text', async () => {
    const person = await ready();
    await addResume(person);
    await addRole(person);
    const data = (await person.request('GET', '/v1/privacy/export')).json<DataExport>();
    expect([data.resumes.length, data.targetRoles.length]).toEqual([1, 1]);
    expect(api.logs.join('')).not.toMatch(/PRIVATE-RESUME|PRIVATE-JOB/);
  });
});
