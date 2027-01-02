import type { Interview, Journey, Progress, TargetRole } from '@sanvad/contracts';
import { schema } from '@sanvad/db';
import { dimensionsFor } from '@sanvad/domain';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Person, startApi, type TestApi } from './harness.js';

let api: TestApi;
beforeAll(async () => {
  api = await startApi();
});
afterAll(() => api.close());

const { interviewQuestions, interviews } = schema;

async function ready(): Promise<Person> {
  const person = await (await new Person(api).signIn()).consent();
  await person.request('PUT', '/v1/profile', {
    targetRole: 'Product manager',
    experienceLevel: 'senior',
    yearsOfExperience: 8,
    skills: [],
    experienceSummary: '',
  });
  return person;
}
async function addRole(person: Person, title: string): Promise<TargetRole> {
  const body = { title, jobDescription: '', interviewDate: null };
  return (await person.request('POST', '/v1/roles', body)).json<TargetRole>();
}
const progress = async (person: Person) =>
  (await person.request('GET', '/v1/progress')).json<Progress>();
const journey = async (person: Person) =>
  (await person.request('GET', '/v1/journey')).json<Journey>();

/** Takes a technical interview with one answer, and writes the result the worker would. */
async function interviewed(
  person: Person,
  roleId: string,
  {
    score,
    reached = 4,
    answer = 'Um, I built it.',
  }: { score: number; reached?: number; answer?: string },
): Promise<string> {
  const { id } = (
    await person.request('POST', '/v1/interviews', { roleId, kind: 'technical' })
  ).json<Interview>();
  await person.request('POST', `/v1/interviews/${id}/answers`, {
    submissionId: randomUUID(),
    answer,
  });
  const questions = await api.db
    .select()
    .from(interviewQuestions)
    .where(eq(interviewQuestions.interviewId, id));
  await api.db
    .update(interviewQuestions)
    .set({
      topic: 'rag',
      evaluation: {
        outcome: 'partial',
        overall: 0,
        scores: dimensionsFor('technical').map((dimension) => ({ dimension, score, evidence: '' })),
        worked: '',
        missing: [],
        terms: [],
        rewrite: null,
        modelAnswer: null,
        gaps: score < 4 ? [{ topic: 'rag', label: 'Chunking', explanation: 'Split text' }] : [],
      },
    })
    .where(eq(interviewQuestions.id, questions.find(({ position }) => position === 0)?.id ?? ''));
  await api.db
    .update(interviews)
    .set({
      status: 'done',
      overall: (score - 1) * 25,
      questionIndex: reached,
      endedAt: new Date(),
      narrative: { headline: '', strengths: [], fixFirst: [], nextSteps: [] },
    })
    .where(eq(interviews.id, id));
  return id;
}

describe('progress', () => {
  it('follows complete interviews for each role from the baseline on', async () => {
    const person = await ready();
    expect(await progress(person)).toEqual({ roles: [] });
    const role = await addRole(person, 'Senior PM');
    await interviewed(person, role.id, { score: 5, reached: 1 });
    expect((await progress(person)).roles).toMatchObject([
      { roleId: role.id, readiness: null, interviews: [], notCounted: 1 },
    ]);
    const baseline = await interviewed(person, role.id, { score: 2 });
    await person.request('POST', '/v1/credits/test-top-up', { requestId: randomUUID() });
    const second = await interviewed(person, role.id, { score: 4, answer: 'I built it.' });
    const other = await addRole(person, 'Founder');

    const { roles } = await progress(person);
    expect(roles.map(({ roleId }) => roleId)).toEqual([other.id, role.id]);
    expect(roles[0]).toMatchObject({ readiness: null, interviews: [], weakTopics: [] });
    expect(roles[1]).toMatchObject({
      readiness: 50,
      notCounted: 1,
      weakTopics: [{ topic: 'rag', label: 'Chunking', answers: 1 }],
      topics: [{ topic: 'rag', first: 5, latest: 4 }],
      simulated: true,
    });
    expect(roles[1]?.interviews.map(({ id, overall }) => [id, overall])).toEqual([
      [baseline, 25],
      [second, 75],
    ]);

    const { events } = await journey(person);
    const marked = events.flatMap((event) => (event.kind === 'milestone' ? event : []));
    expect(marked.map(({ milestone, interviewId }) => [milestone, interviewId])).toEqual([
      ['first_solid', second],
      ['above_baseline', second],
      ['fillers_halved', second],
      ['strong_dimension', second],
      ['baseline_set', baseline],
    ]);
  });
});

describe('the journey', () => {
  it('lists what someone did, newest first, and shows nobody else', async () => {
    const person = await ready();
    const role = await addRole(person, 'Senior PM');
    const task = role.plan[0]?.tasks[0];
    const setDone = (done: boolean) =>
      person.request('PUT', `/v1/roles/${role.id}/tasks/${task?.id}`, { done });
    await setDone(true);
    await person.submit({ questionId: (await person.question()).id });

    const { events, truncated } = await journey(person);
    expect(truncated).toBe(false);
    expect(events.map(({ kind }) => kind)).toEqual([
      'answer_scored',
      'task_done',
      'role_added',
      'joined',
    ]);
    expect(events[1]).toMatchObject({ text: task?.text, role: { title: 'Senior PM' } });
    await setDone(false);
    expect((await journey(person)).events.map(({ kind }) => kind)).not.toContain('task_done');

    const other = await new Person(api).signIn();
    expect((await journey(other)).events.map(({ kind }) => kind)).toEqual(['joined']);
  });
  it('needs a sign-in', async () => {
    const visitor = new Person(api);
    expect((await visitor.request('GET', '/v1/progress')).statusCode).toBe(401);
    expect((await visitor.request('GET', '/v1/journey')).statusCode).toBe(401);
  });
});
