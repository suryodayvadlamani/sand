import type { Attempt, AttemptPage, Credits } from '@sanvad/contracts';
import { schema } from '@sanvad/db';
import { eq, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ANSWER, errorCode, Person, startApi, type TestApi } from './harness.js';

let api: TestApi;
beforeAll(async () => {
  api = await startApi();
});
afterAll(() => api.close());

const ready = async (target = api) => (await new Person(target).signIn()).consent();

describe('practising', () => {
  it('needs consent first, and respects its withdrawal', async () => {
    const person = await new Person(api).signIn();
    const { id: questionId } = await person.question();
    expect(errorCode((await person.submit({ questionId })).response)).toBe('CONSENT_REQUIRED');
    await person.consent();
    expect((await person.submit({ questionId })).last?.type).toBe('completed');
    await person.consent(false);
    expect(errorCode((await person.submit({ questionId })).response)).toBe('CONSENT_REQUIRED');
  });

  it('streams feedback, charges one credit and logs the call', async () => {
    const person = await ready();
    const question = await person.question();
    const { events, last, response } = await person.submit({ questionId: question.id });
    expect(response.headers['content-type']).toContain('text/event-stream');
    expect(events[0]?.type).toBe('started');
    expect(events.filter((event) => event.type === 'partial').length).toBeGreaterThan(1);
    if (last?.type !== 'completed') throw new Error('Expected a completed event');
    expect(last.creditBalance).toBe(9);
    expect(last.attempt.evaluation).toMatchObject({
      simulated: true,
      overall: expect.any(Number) as number,
    });
    const calls = await api.db
      .select()
      .from(schema.llmCalls)
      .where(eq(schema.llmCalls.subjectId, last.attempt.id));
    expect(calls).toMatchObject([{ status: 'succeeded', callType: 'practice_feedback' }]);
    expect(JSON.stringify(calls)).not.toContain('billing migration');
  });

  it('does not offer a skipped or answered question again straight away', async () => {
    const person = await ready();
    const seen = new Set<string>();
    for (let count = 0; count < 4; count += 1) {
      const question = await person.question();
      expect(seen.has(question.id)).toBe(false);
      seen.add(question.id);
      if (count % 2 === 0)
        await person.request('POST', `/v1/practice/questions/${question.id}/skip`);
      else await person.submit({ questionId: question.id });
    }
  });

  it('never sends the marking guide to the client', async () => {
    const person = await ready();
    const question = await person.question();
    expect(Object.keys(question).sort()).toEqual(['competency', 'difficulty', 'id', 'prompt']);
    const hint = (await person.request('GET', `/v1/practice/questions/${question.id}/hint`)).json<{
      hint: string;
    }>();
    expect(hint.hint.length).toBeGreaterThan(10);
  });

  it('pages through history without gaps or repeats', async () => {
    const person = await ready();
    const { id: questionId } = await person.question();
    const submitted = [];
    for (let count = 0; count < 5; count += 1) {
      const { last } = await person.submit({ questionId });
      if (last?.type === 'completed') submitted.unshift(last.attempt.id);
    }
    const found: string[] = [];
    let cursor: string | null = '';
    while (cursor !== null) {
      const query: string = cursor && `&cursor=${cursor}`;
      const page: AttemptPage = (
        await person.request('GET', `/v1/practice/attempts?limit=2${query}`)
      ).json<AttemptPage>();
      found.push(...page.items.map((item) => item.id));
      cursor = page.nextCursor;
    }
    expect(found).toEqual(submitted);
  });
});

describe('credits', () => {
  it('charges once when the same submission is sent again', async () => {
    const person = await ready();
    const { id: questionId } = await person.question();
    const submission = { questionId, submissionId: randomUUID() };
    const [first, second] = [await person.submit(submission), await person.submit(submission)];
    expect(second.last).toEqual(first.last);
    expect(await person.balance()).toBe(9);
    const changed = await person.submit({ ...submission, answer: `${ANSWER} And more.` });
    expect(errorCode(changed.response)).toBe('IDEMPOTENCY_CONFLICT');
  });

  it('charges once when copies arrive at the same moment', async () => {
    const person = await ready();
    const { id: questionId } = await person.question();
    const submissionId = randomUUID();
    const results = await Promise.all(
      Array.from({ length: 5 }, () => person.submit({ questionId, submissionId })),
    );
    expect(results.filter(({ last }) => last?.type === 'completed')).toHaveLength(1);
    expect(await person.balance()).toBe(9);
  });

  it('cannot be overspent by simultaneous answers', async () => {
    const person = await ready();
    const { id: questionId } = await person.question();
    const results = await Promise.all(
      Array.from({ length: 14 }, () => person.submit({ questionId })),
    );
    expect(results.filter(({ last }) => last?.type === 'completed')).toHaveLength(10);
    const refused = results.filter(({ response }) => response.statusCode === 402);
    expect(refused).toHaveLength(4);
    expect(await person.balance()).toBe(0);
  });

  it('cannot be rewritten in the database', async () => {
    await expect(
      api.db.execute(sql`update credit_ledger set amount = 1000 where kind = 'grant'`),
    ).rejects.toThrow();
    await expect(api.db.execute(sql`delete from credit_ledger`)).rejects.toThrow();
    await expect(api.db.execute(sql`truncate credit_ledger`)).rejects.toThrow();
  });
});

describe('isolation between people', () => {
  it('hides attempts from everyone else', async () => {
    const [owner, other] = [await ready(), await ready()];
    const { id: questionId } = await owner.question();
    const { last } = await owner.submit({ questionId });
    if (last?.type !== 'completed') throw new Error('Expected a completed event');
    const attemptId = last.attempt.id;
    expect((await other.request('GET', `/v1/practice/attempts/${attemptId}`)).statusCode).toBe(404);
    expect(
      (await other.submit({ questionId, retryOfAttemptId: attemptId })).response.statusCode,
    ).toBe(404);
    expect(
      (await other.request('GET', `/v1/practice/attempts?cursor=${attemptId}`)).json<AttemptPage>()
        .items,
    ).toEqual([]);
    expect(
      (await owner.request('GET', `/v1/practice/attempts/${attemptId}`)).json<Attempt>().answer,
    ).toBe(ANSWER);
  });
});

describe('when the model fails', () => {
  let failing: TestApi;
  beforeAll(async () => {
    // Nothing listens here, so the real Anthropic adapter fails to connect.
    vi.stubEnv('ANTHROPIC_BASE_URL', 'http://127.0.0.1:9');
    failing = await startApi({ AI_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'not-a-real-key' });
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await failing.close();
  });

  it('returns the credit, and the same submission works once the model is back', async () => {
    const person = await ready(failing);
    const { id: questionId } = await person.question();
    const submissionId = randomUUID();
    const { last } = await person.submit({ questionId, submissionId });
    expect(last).toMatchObject({ type: 'failed', error: { code: 'AI_UNAVAILABLE' } });
    const credits = (await person.request('GET', '/v1/credits')).json<Credits>();
    expect(credits.balance).toBe(10);
    expect(credits.entries.map((entry) => entry.kind).sort()).toEqual([
      'grant',
      'release',
      'reserve',
    ]);

    const recovered = new Person(api, person.email);
    recovered.cookie = person.cookie;
    expect((await recovered.submit({ questionId, submissionId })).last?.type).toBe('completed');
    expect(await recovered.balance()).toBe(9);
  });
});

describe('limits', () => {
  it('stops at the daily spend ceiling without taking a credit', async () => {
    const limited = await startApi({ AI_USER_DAILY_LIMIT_USD: '0.01' });
    try {
      const person = await ready(limited);
      const { id: questionId } = await person.question();
      const { response } = await person.submit({ questionId });
      expect([response.statusCode, errorCode(response)]).toEqual([429, 'DAILY_LIMIT_REACHED']);
      expect(await person.balance()).toBe(10);
    } finally {
      await limited.close();
    }
  });

  it('limits evaluations per minute and says when to retry', async () => {
    const limited = await startApi({ AI_EVALUATIONS_PER_MINUTE: '1' });
    try {
      const person = await ready(limited);
      const { id: questionId } = await person.question();
      await person.submit({ questionId });
      const { response } = await person.submit({ questionId });
      expect([response.statusCode, errorCode(response)]).toEqual([429, 'RATE_LIMITED']);
      expect(Number(response.headers['retry-after'])).toBeGreaterThan(0);
      expect(await person.balance()).toBe(9);
    } finally {
      await limited.close();
    }
  });
});
