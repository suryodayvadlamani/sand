import type { Credits, DataExport, Interview, TargetRole } from '@sanvad/contracts';
import { schema } from '@sanvad/db';
import { dimensionsFor } from '@sanvad/domain';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { errorCode, Person, startApi, type TestApi } from './harness.js';

let api: TestApi;
beforeAll(async () => {
  api = await startApi();
});
afterAll(() => api.close());

const { interviewQuestions, interviews } = schema;
/** The simulated interviewer moves on when an answer has a figure in it, and follows up when not. */
const COMPLETE = 'PRIVATE-ANSWER I cut costs by 20 percent.';
const VAGUE = 'I improved things a lot.';

async function addRole(person: Person): Promise<string> {
  const body = { title: 'Senior PM', jobDescription: '', interviewDate: null };
  return (await person.request('POST', '/v1/roles', body)).json<TargetRole>().id;
}
async function ready() {
  const person = await (await new Person(api).signIn()).consent();
  await person.request('PUT', '/v1/profile', {
    targetRole: 'Product manager',
    experienceLevel: 'senior',
    yearsOfExperience: 8,
    skills: [],
    experienceSummary: '',
  });
  return { person, roleId: await addRole(person) };
}
const start = (person: Person, roleId: string, kind = 'mixed') =>
  person.request('POST', '/v1/interviews', { roleId, kind });
const answer = (person: Person, id: string, text: string | null, submissionId = randomUUID()) =>
  person.request('POST', `/v1/interviews/${id}/answers`, { submissionId, answer: text });
const read = async (person: Person, id: string) =>
  (await person.request('GET', `/v1/interviews/${id}`)).json<Interview>();

async function started(kind = 'mixed') {
  const { person, roleId } = await ready();
  const interview = (await start(person, roleId, kind)).json<Interview>();
  return { person, roleId, interview, id: interview.id };
}

/** Writes the result the worker would, without queueing a job a running worker could pick up. */
async function markScored(id: string, score: number, reached = 4) {
  const questions = await api.db
    .select()
    .from(interviewQuestions)
    .where(eq(interviewQuestions.interviewId, id));
  for (const { id: questionId, kind, position } of questions) {
    if (position > 0) continue;
    await api.db
      .update(interviewQuestions)
      .set({
        evaluation: {
          outcome: 'strong',
          overall: (score - 1) * 25,
          scores: dimensionsFor(kind).map((dimension) => ({ dimension, score, evidence: '' })),
          worked: '',
          missing: [],
          terms: [],
          rewrite: null,
          modelAnswer: null,
          gaps: [],
        },
      })
      .where(eq(interviewQuestions.id, questionId));
  }
  await api.db
    .update(interviews)
    .set({
      status: 'done',
      overall: (score - 1) * 25,
      questionIndex: reached,
      narrative: { headline: 'Done', strengths: [], fixFirst: [], nextSteps: [] },
    })
    .where(eq(interviews.id, id));
}

describe('starting an interview', () => {
  it('holds five credits and shows only the first question', async () => {
    const { person, interview } = await started();
    expect(interview).toMatchObject({
      status: 'active',
      questionCount: 5,
      questionNumber: 1,
      report: null,
      simulated: true,
    });
    expect(interview.turns).toHaveLength(1);
    expect(interview.turns[0]?.text).toContain('Senior PM');
    expect(JSON.stringify(interview)).not.toMatch(/lookFor|build first/);
    expect(await person.balance()).toBe(5);
  });
  it('allows one at a time, and charges once for a double click', async () => {
    const { person, roleId } = await ready();
    const responses = await Promise.all([start(person, roleId), start(person, roleId)]);
    expect(responses.map(({ statusCode }) => statusCode).sort()).toEqual([200, 400]);
    expect((await start(person, roleId)).statusCode).toBe(400);
    expect(await person.balance()).toBe(5);
  });
  it('needs consent, a role of your own and enough credits', async () => {
    const { person, roleId } = await ready();
    const other = await (await new Person(api).signIn()).consent();
    expect((await start(other, roleId)).statusCode).toBe(404);
    for (let count = 0; count < 6; count += 1) {
      await person.submit({ questionId: (await person.question()).id });
    }
    expect(errorCode(await start(person, roleId))).toBe('INSUFFICIENT_CREDITS');
    await person.consent(false);
    expect(errorCode(await start(person, roleId))).toBe('CONSENT_REQUIRED');
    expect(await person.balance()).toBe(4);
  });
});

describe('the conversation', () => {
  it('follows up at most twice, then moves on', async () => {
    const { person, id } = await started();
    const numbers: number[] = [];
    for (let count = 0; count < 3; count += 1) {
      numbers.push((await answer(person, id, VAGUE)).json<Interview>().questionNumber);
    }
    expect(numbers).toEqual([1, 1, 2]);
    expect((await answer(person, id, COMPLETE)).json<Interview>().questionNumber).toBe(3);
    expect((await answer(person, id, null)).json<Interview>().questionNumber).toBe(4);
  });
  it('takes the same answer once, even when sent twice at the same time', async () => {
    const { person, id } = await started();
    const submissionId = randomUUID();
    const send = () => answer(person, id, COMPLETE, submissionId);
    const responses = await Promise.all([send(), send()]);
    responses.push(await send());
    expect(responses.map(({ statusCode }) => statusCode)).toEqual([200, 200, 200]);
    expect((await read(person, id)).turns).toHaveLength(3);
  });
  it('keeps only one of two different answers sent at once', async () => {
    const { person, id } = await started();
    const responses = await Promise.all([answer(person, id, COMPLETE), answer(person, id, VAGUE)]);
    expect(responses.map(({ statusCode }) => statusCode).sort()).toEqual([200, 409]);
    expect((await read(person, id)).turns).toHaveLength(3);
  });
  it('goes to scoring after the last question and takes no more answers', async () => {
    const { person, id } = await started();
    for (let count = 0; count < 5; count += 1) await answer(person, id, COMPLETE);
    expect((await read(person, id)).status).not.toBe('active');
    expect((await answer(person, id, COMPLETE)).statusCode).toBe(400);
  });
});

describe('ending an interview', () => {
  it('needs an answer before there can be a report', async () => {
    const { person, id } = await started();
    await answer(person, id, null);
    const finish = () => person.request('POST', `/v1/interviews/${id}/finish`);
    expect((await finish()).statusCode).toBe(400);
    await answer(person, id, COMPLETE);
    expect((await finish()).json<Interview>().status).not.toBe('active');
    expect((await finish()).statusCode).toBe(200);
  });
  it('holds credits again when failed scoring is retried', async () => {
    const { person, id } = await started();
    await api.db.update(interviews).set({ status: 'failed' }).where(eq(interviews.id, id));
    const retry = () => person.request('POST', `/v1/interviews/${id}/finish`);
    await Promise.all([retry(), retry()]);
    const { entries } = (await person.request('GET', '/v1/credits')).json<Credits>();
    expect(entries.filter(({ kind }) => kind === 'reserve')).toHaveLength(2);
  });
  it('gives the credits back when an unfinished one is deleted, alone or with its role', async () => {
    const { person, roleId, id } = await started();
    expect((await person.request('DELETE', `/v1/interviews/${id}`)).statusCode).toBe(204);
    expect(await person.balance()).toBe(10);
    await start(person, roleId);
    expect((await person.request('DELETE', `/v1/roles/${roleId}`)).statusCode).toBe(204);
    expect(await person.balance()).toBe(10);
    expect((await person.request('GET', '/v1/interviews')).json()).toEqual({ items: [] });
  });
});

describe('the report', () => {
  it('compares with the first complete interview for the role', async () => {
    const { person, roleId, id: partial } = await started('behavioural');
    await answer(person, partial, COMPLETE);
    await markScored(partial, 5, 1);
    expect((await read(person, partial)).report).toMatchObject({
      isBaseline: false,
      baselineOverall: null,
    });
    await person.request('POST', '/v1/credits/test-top-up', { requestId: randomUUID() });

    const ids: string[] = [];
    for (const score of [2, 4]) {
      const { id } = (await start(person, roleId, 'behavioural')).json<Interview>();
      await answer(person, id, COMPLETE);
      await markScored(id, score);
      ids.push(id);
    }
    const [first, second] = await Promise.all(ids.map((id) => read(person, id)));
    expect(first?.report).toMatchObject({ isBaseline: true, baselineOverall: null, overall: 25 });
    expect(second?.report).toMatchObject({ isBaseline: false, baselineOverall: 25, overall: 75 });
    expect(second?.report?.dimensions).toContainEqual({
      dimension: 'impact',
      score: 4,
      baseline: 2,
    });
    expect(second?.report?.questions.map(({ status }) => status)).toEqual([
      'scored',
      'not_answered',
      'not_answered',
      'not_answered',
      'not_answered',
    ]);
  });
});

describe('privacy of interviews', () => {
  it('hides them from everyone else, exports them and never logs an answer', async () => {
    const { person, id } = await started();
    await answer(person, id, COMPLETE);
    const other = await (await new Person(api).signIn()).consent();
    for (const response of [
      await other.request('GET', `/v1/interviews/${id}`),
      await answer(other, id, COMPLETE),
      await other.request('POST', `/v1/interviews/${id}/finish`),
      await other.request('DELETE', `/v1/interviews/${id}`),
    ]) {
      expect(response.statusCode).toBe(404);
    }
    const data = (await person.request('GET', '/v1/privacy/export')).json<DataExport>();
    expect(data.interviews[0]?.turns[1]?.text).toBe(COMPLETE);
    expect(api.logs.join('')).not.toContain('PRIVATE-ANSWER');
  });
});
