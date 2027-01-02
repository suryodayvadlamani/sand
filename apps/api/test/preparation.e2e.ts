import type {
  DataExport,
  ProfileDraft,
  Resume,
  TailoredResume,
  TargetRole,
} from '@sanvad/contracts';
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
  'PRIVATE-RESUME asha@example.com Product manager with 8 years of experience in payments. Skills: SQL, roadmapping.';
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

const tailor = (person: Person, role: TargetRole, resume: Resume) =>
  person.request('POST', `/v1/roles/${role.id}/tailored-resumes`, { resumeId: resume.id });
const listTailored = async (person: Person) =>
  (await person.request('GET', '/v1/tailored-resumes')).json<{ items: TailoredResume[] }>().items;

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

describe('tailored resumes', () => {
  it('writes a version for a role with contact details in place, and charges no credits', async () => {
    const person = await ready();
    const [resume, role] = [await addResume(person), await addRole(person)];
    const balance = await person.balance();
    const made = (await tailor(person, role, resume)).json<TailoredResume>();
    expect(made).toMatchObject({
      role: { id: role.id, title: 'Senior PM' },
      basedOn: 'Mine',
      simulated: true,
      checks: { figures: [], terms: [], missingContacts: [] },
    });
    expect(made.text).toContain('asha@example.com');
    expect(await listTailored(person)).toEqual([made]);
    expect(await person.balance()).toBe(balance);
  });
  it('outlives the original, and goes when deleted or when its role is', async () => {
    const person = await ready();
    const [resume, role] = [await addResume(person), await addRole(person)];
    const { id } = (await tailor(person, role, resume)).json<TailoredResume>();
    await tailor(person, role, resume);
    await person.request('DELETE', `/v1/resumes/${resume.id}`);
    expect(await listTailored(person)).toHaveLength(2);
    expect((await person.request('DELETE', `/v1/tailored-resumes/${id}`)).statusCode).toBe(204);
    expect(await listTailored(person)).toHaveLength(1);
    await person.request('DELETE', `/v1/roles/${role.id}`);
    expect(await listTailored(person)).toEqual([]);
  });
  it('stops at the limit for a role', async () => {
    const person = await ready();
    const [resume, role] = [await addResume(person), await addRole(person)];
    for (let count = 0; count < PREPARATION_LIMITS.maxTailoredPerRole; count += 1) {
      expect((await tailor(person, role, resume)).statusCode).toBe(200);
    }
    expect(errorCode(await tailor(person, role, resume))).toBe('VALIDATION_FAILED');
  });
  it('needs consent', async () => {
    const person = await new Person(api).signIn();
    const resume = await addResume(person);
    const role = { id: randomUUID() } as TargetRole;
    expect(errorCode(await tailor(person, role, resume))).toBe('CONSENT_REQUIRED');
  });
});

describe('privacy of preparation data', () => {
  it('hides one person’s resumes and roles from everyone else', async () => {
    const [owner, other] = [await ready(), await ready()];
    const resume = await addResume(owner);
    const role = await addRole(owner);
    const task = role.plan[0]?.tasks[0]?.id ?? randomUUID();
    const made = (await tailor(owner, role, resume)).json<TailoredResume>();
    // Neither someone else's role nor someone else's resume can be used.
    expect((await tailor(other, role, await addResume(other))).statusCode).toBe(404);
    expect((await tailor(other, await addRole(other), resume)).statusCode).toBe(404);
    for (const [method, url, body] of [
      ['POST', `/v1/resumes/${resume.id}/profile-draft`, undefined],
      ['DELETE', `/v1/resumes/${resume.id}`, undefined],
      ['DELETE', `/v1/tailored-resumes/${made.id}`, undefined],
      ['GET', `/v1/roles/${role.id}`, undefined],
      ['DELETE', `/v1/roles/${role.id}`, undefined],
      ['PUT', `/v1/roles/${role.id}/tasks/${task}`, { done: true }],
    ] as const) {
      expect((await other.request(method, url, body)).statusCode).toBe(404);
    }
    const stranger = await ready();
    for (const url of ['/v1/resumes', '/v1/roles', '/v1/tailored-resumes']) {
      expect((await stranger.request('GET', url)).json()).toEqual({ items: [] });
    }
  });
  it('exports all of it and never logs their text', async () => {
    const person = await ready();
    await tailor(person, await addRole(person), await addResume(person));
    const data = (await person.request('GET', '/v1/privacy/export')).json<DataExport>();
    const { resumes, targetRoles, tailoredResumes } = data;
    expect([resumes, targetRoles, tailoredResumes].map(({ length }) => length)).toEqual([1, 1, 1]);
    expect(api.logs.join('')).not.toMatch(/PRIVATE-RESUME|PRIVATE-JOB|asha@example/);
  });
});
