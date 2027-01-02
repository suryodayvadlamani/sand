import type {
  CoachingSession,
  CoachingSummary,
  DataExport,
  Interview,
  Journey,
  Progress,
  TargetRole,
} from '@sanvad/contracts';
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
/** The simulated assessor calls an answer solid when it has a figure in it. */
const SOLID = 'PRIVATE-ANSWER I cut costs by 20 percent.';
const WEAK = 'I improved things a lot.';

async function ready() {
  const person = await (await new Person(api).signIn()).consent();
  await person.request('PUT', '/v1/profile', {
    targetRole: 'Product manager',
    experienceLevel: 'senior',
    yearsOfExperience: 8,
    skills: [],
    experienceSummary: '',
  });
  const body = { title: 'Senior PM', jobDescription: '', interviewDate: null };
  const { id } = (await person.request('POST', '/v1/roles', body)).json<TargetRole>();
  return { person, roleId: id };
}
const start = (person: Person, roleId: string, topic: string | null = null) =>
  person.request('POST', '/v1/coaching', { roleId, kind: 'mixed', topic });
async function started(topic: string | null = null) {
  const { person, roleId } = await ready();
  const session = (await start(person, roleId, topic)).json<CoachingSession>();
  return { person, roleId, session, id: session.id };
}
const act = (person: Person, id: string, action: 'hint' | 'next', questionNumber: number) =>
  person.request('POST', `/v1/coaching/${id}/${action}`, { questionNumber });
const answer = (
  person: Person,
  id: string,
  questionNumber: number,
  text: string,
  submissionId = randomUUID(),
) =>
  person.request('POST', `/v1/coaching/${id}/answers`, {
    submissionId,
    questionNumber,
    answer: text,
  });
const read = async (person: Person, id: string) =>
  (await person.request('GET', `/v1/coaching/${id}`)).json<CoachingSession>();

describe('coached practice', () => {
  it('shows one question at a time, with its hint only when asked for', async () => {
    const { person, session, id } = await started();
    expect(session).toMatchObject({
      status: 'active',
      questionCount: 4,
      questionNumber: 1,
      topic: null,
      simulated: true,
    });
    expect(session.questions).toHaveLength(1);
    expect(session.questions[0]?.hint).toBeNull();
    const hinted = (await act(person, id, 'hint', 1)).json<CoachingSession>();
    expect(hinted.questions[0]?.hint).toEqual(expect.any(String));
  });

  it('scores every try at once, for one credit each', async () => {
    const { person, id } = await started();
    const balance = await person.balance();
    const first = (await answer(person, id, 1, WEAK)).json<CoachingSession>();
    expect(first.questions[0]?.answers).toMatchObject([
      { text: WEAK, evaluation: { overall: 25 } },
    ]);
    const second = (await answer(person, id, 1, SOLID)).json<CoachingSession>();
    expect(second).toMatchObject({ questionNumber: 1, firstScore: 25, latestScore: 75 });
    expect(await person.balance()).toBe(balance - 2);
  });

  it('stores and charges an answer sent twice only once', async () => {
    const { person, id } = await started();
    const balance = await person.balance();
    const submissionId = randomUUID();
    await Promise.all([1, 2].map(() => answer(person, id, 1, SOLID, submissionId)));
    await answer(person, id, 1, SOLID, submissionId);
    expect((await read(person, id)).questions[0]?.answers).toHaveLength(1);
    expect(await person.balance()).toBe(balance - 1);
  });

  it('moves on once, refuses answers to a question left behind, and ends after the last', async () => {
    const { person, id } = await started();
    await Promise.all([1, 2].map(() => act(person, id, 'next', 1)));
    expect((await read(person, id)).questionNumber).toBe(2);
    const balance = await person.balance();
    expect(errorCode(await answer(person, id, 1, SOLID))).toBe('VALIDATION_FAILED');
    expect(await person.balance()).toBe(balance);
    for (const number of [2, 3, 4]) await act(person, id, 'next', number);
    expect(await read(person, id)).toMatchObject({ status: 'done', latestScore: null });
    expect(errorCode(await answer(person, id, 4, SOLID))).toBe('VALIDATION_FAILED');
  });

  it('allows one session at a time, until it is finished', async () => {
    const { person, roleId, id } = await started();
    expect(errorCode(await start(person, roleId))).toBe('VALIDATION_FAILED');
    await person.request('POST', `/v1/coaching/${id}/finish`);
    expect((await start(person, roleId)).statusCode).toBe(200);
  });

  it('needs consent, and a credit for each answer', async () => {
    const { person, roleId, id } = await started();
    for (let left = await person.balance(); left > 0; left -= 1) await answer(person, id, 1, WEAK);
    expect(errorCode(await answer(person, id, 1, WEAK))).toBe('INSUFFICIENT_CREDITS');
    await person.request('POST', `/v1/coaching/${id}/finish`);
    expect(errorCode(await start(person, roleId))).toBe('INSUFFICIENT_CREDITS');
    await person.consent(false);
    expect(errorCode(await start(person, roleId))).toBe('CONSENT_REQUIRED');
  });

  it('is private, exported, deletable and never logged', async () => {
    const { person, roleId, id } = await started();
    await answer(person, id, 1, SOLID);
    const other = await new Person(api).signIn();
    await other.consent();
    const attempts = [
      other.request('GET', `/v1/coaching/${id}`),
      other.request('DELETE', `/v1/coaching/${id}`),
      other.request('POST', `/v1/coaching/${id}/finish`),
      act(other, id, 'hint', 1),
      act(other, id, 'next', 1),
      answer(other, id, 1, SOLID),
      start(other, roleId),
    ];
    for (const attempt of attempts) expect((await attempt).statusCode).toBe(404);
    const data = (await person.request('GET', '/v1/privacy/export')).json<DataExport>();
    expect(data.coachingSessions).toEqual([await read(person, id)]);
    expect(api.logs.join('')).not.toContain('PRIVATE-ANSWER');
    expect((await person.request('DELETE', `/v1/coaching/${id}`)).statusCode).toBe(204);
    const list = (await person.request('GET', '/v1/coaching')).json<{ items: CoachingSummary[] }>();
    expect(list.items).toEqual([]);
  });
});

describe('retests', () => {
  /** A finished interview that missed something on RAG, written as the worker would. */
  async function missedRag(person: Person, roleId: string): Promise<void> {
    const { id } = (
      await person.request('POST', '/v1/interviews', { roleId, kind: 'technical' })
    ).json<Interview>();
    await person.request('POST', `/v1/interviews/${id}/answers`, {
      submissionId: randomUUID(),
      answer: 'I built it.',
    });
    const [question] = await api.db
      .select()
      .from(interviewQuestions)
      .where(eq(interviewQuestions.interviewId, id))
      .orderBy(interviewQuestions.position)
      .limit(1);
    await api.db
      .update(interviewQuestions)
      .set({
        evaluation: {
          outcome: 'partial',
          overall: 25,
          scores: dimensionsFor('technical').map((dimension) => ({
            dimension,
            score: 2,
            evidence: '',
          })),
          worked: '',
          missing: [],
          terms: [],
          rewrite: null,
          modelAnswer: null,
          gaps: [{ topic: 'rag', label: 'Chunking', explanation: 'Split text' }],
        },
      })
      .where(eq(interviewQuestions.id, question?.id ?? ''));
    await api.db
      .update(interviews)
      .set({
        status: 'done',
        overall: 25,
        questionIndex: 4,
        endedAt: new Date(),
        narrative: { headline: '', strengths: [], fixFirst: [], nextSteps: [] },
      })
      .where(eq(interviews.id, id));
  }
  const role = async (person: Person) =>
    (await person.request('GET', '/v1/progress')).json<Progress>().roles[0];
  const weakTopics = async (person: Person) =>
    (await role(person))?.weakTopics.map(({ topic }) => topic);

  async function retest(person: Person, roleId: string, tries: string[][]) {
    const { id, questionCount } = (await start(person, roleId, 'rag')).json<CoachingSession>();
    expect(questionCount).toBe(3);
    for (const [index, texts] of tries.entries()) {
      for (const text of texts) await answer(person, id, index + 1, text);
      await act(person, id, 'next', index + 1);
    }
    return read(person, id);
  }

  it('clears a weak topic on solid first tries, until an interview shows it again', async () => {
    const { person, roleId } = await ready();
    await missedRag(person, roleId);
    await person.request('POST', '/v1/credits/test-top-up', { requestId: randomUUID() });
    const readiness = (await role(person))?.readiness;
    expect(await weakTopics(person)).toEqual(['rag']);

    const learned = [[WEAK, SOLID], [WEAK, SOLID], [SOLID]];
    expect(await retest(person, roleId, learned)).toMatchObject({ status: 'done', passed: false });
    expect(await weakTopics(person)).toEqual(['rag']);

    expect(await retest(person, roleId, [[SOLID], [SOLID], [SOLID]])).toMatchObject({
      passed: true,
    });
    expect(await weakTopics(person)).toEqual([]);
    expect((await role(person))?.readiness).toBe(readiness);
    const { events } = (await person.request('GET', '/v1/journey')).json<Journey>();
    expect(events.find(({ kind }) => kind === 'coaching_done')).toMatchObject({
      topic: 'rag',
      passed: true,
      score: 75,
    });

    await missedRag(person, roleId);
    expect(await weakTopics(person)).toEqual(['rag']);
  });

  it('has no hints, and only topics that can be asked about', async () => {
    const { person, roleId, id } = await started('rag');
    expect(errorCode(await act(person, id, 'hint', 1))).toBe('VALIDATION_FAILED');
    await person.request('DELETE', `/v1/coaching/${id}`);
    expect(errorCode(await start(person, roleId, 'mock_interview'))).toBe('VALIDATION_FAILED');
  });
});
