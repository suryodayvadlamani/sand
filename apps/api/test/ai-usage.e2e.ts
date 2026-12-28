import type { AiUserUsage, MyUsage } from '@sanvad/contracts';
import { schema } from '@sanvad/db';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { errorCode, Person, startApi, type TestApi } from './harness.js';

let api: TestApi;
let admin: Person;
beforeAll(async () => {
  api = await startApi();
  admin = await new Person(api).signIn();
  await api.db
    .update(schema.users)
    .set({ role: 'admin' })
    .where(eq(schema.users.email, admin.email));
});
afterAll(() => api.close());

async function ownerOf(person: Person) {
  const [row] = await api.db
    .select({ userId: schema.users.id, orgId: schema.memberships.organizationId })
    .from(schema.users)
    .innerJoin(schema.memberships, eq(schema.memberships.userId, schema.users.id))
    .where(eq(schema.users.email, person.email));
  return row!;
}

/** One logged call: 100 input, 20 cache read, 30 cache write, 50 output = 200 tokens, 1,000 micro-dollars. */
const call = (owner: { userId: string; orgId: string }, createdAt: Date) => ({
  ...owner,
  callType: 'practice_feedback',
  promptVersion: 'practice-feedback/1',
  model: 'claude-opus-5-5',
  status: 'succeeded' as const,
  inputTokens: 100,
  cacheReadTokens: 20,
  cacheWriteTokens: 30,
  outputTokens: 50,
  costMicroUsd: 1_000,
  latencyMs: 1_000,
  createdAt,
});

const daysAgo = (days: number) => {
  const date = new Date();
  date.setUTCHours(12, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() - days);
  return date;
};
const dayOf = (date: Date) => date.toISOString().slice(0, 10);

async function byUser(query: string): Promise<AiUserUsage> {
  const response = await admin.request('GET', `/v1/admin/ai-usage/by-user?${query}`);
  expect(response.statusCode).toBe(200);
  return response.json<AiUserUsage>();
}

describe('AI usage per person', () => {
  let firstPerson: Person;
  let secondPerson: Person;
  let first: { userId: string; orgId: string };
  let second: { userId: string; orgId: string };

  beforeAll(async () => {
    firstPerson = await new Person(api).signIn();
    secondPerson = await new Person(api).signIn();
    first = await ownerOf(firstPerson);
    second = await ownerOf(secondPerson);
    // Two calls today and one 40 days ago for the first person, one today for the second.
    await api.db
      .insert(schema.llmCalls)
      .values([
        call(first, daysAgo(0)),
        call(first, daysAgo(0)),
        call(first, daysAgo(40)),
        call(second, daysAgo(0)),
      ]);
  });

  it('totals one person per day', async () => {
    const usage = await byUser(`period=day&periods=1&userId=${first.userId}`);
    expect(usage.rows).toEqual([
      {
        userId: first.userId,
        periodStart: dayOf(daysAgo(0)),
        calls: 2,
        inputTokens: 260,
        cachedInputTokens: 40,
        outputTokens: 100,
        totalTokens: 400,
        costMicroUsd: 2_000,
      },
    ]);
    expect(usage).toMatchObject({ period: 'day', periods: 1, truncated: false });
  });

  it('leaves out calls before the first period', async () => {
    const usage = await byUser(`period=week&periods=1&userId=${first.userId}`);
    expect(usage.rows.map((row) => row.calls)).toEqual([2]);
  });

  it('splits by month, newest first, and starts each period on its first day', async () => {
    const usage = await byUser(`period=month&periods=3&userId=${first.userId}`);
    expect(usage.rows.map((row) => row.calls).reduce((sum, calls) => sum + calls, 0)).toBe(3);
    expect(usage.rows.every((row) => row.periodStart.endsWith('-01'))).toBe(true);
    const starts = usage.rows.map((row) => row.periodStart);
    expect(starts).toEqual([...starts].sort().reverse());
  });

  it('lists every person when no one is named', async () => {
    const usage = await byUser('period=day&periods=1');
    const people = usage.rows.map((row) => row.userId);
    expect(people).toEqual(expect.arrayContaining([first.userId, second.userId]));
  });

  it('rejects an unknown period or too many periods', async () => {
    for (const query of ['period=year', 'period=day&periods=91', 'period=day&periods=0']) {
      const response = await admin.request('GET', `/v1/admin/ai-usage/by-user?${query}`);
      expect([response.statusCode, errorCode(response)]).toEqual([400, 'VALIDATION_FAILED']);
    }
  });

  it('is for admins only, and records who looked at whom', async () => {
    const person = await new Person(api).signIn();
    expect((await person.request('GET', '/v1/admin/ai-usage/by-user')).statusCode).toBe(403);
    const events = await api.db
      .select()
      .from(schema.auditEvents)
      .where(
        and(
          eq(schema.auditEvents.action, 'admin.ai_usage_by_user_viewed'),
          eq(schema.auditEvents.subjectId, first.userId),
        ),
      );
    expect(events.length).toBeGreaterThan(0);
  });

  describe('your own usage', () => {
    const mine = async (person: Person, query: string): Promise<MyUsage> => {
      const response = await person.request('GET', `/v1/usage?${query}`);
      expect(response.statusCode).toBe(200);
      return response.json<MyUsage>();
    };

    it('shows a person their own totals per day, with no user ids', async () => {
      const usage = await mine(firstPerson, 'period=day&periods=1');
      expect(usage.rows).toEqual([
        {
          periodStart: dayOf(daysAgo(0)),
          calls: 2,
          inputTokens: 260,
          cachedInputTokens: 40,
          outputTokens: 100,
          totalTokens: 400,
          costMicroUsd: 2_000,
        },
      ]);
      expect(usage.totals).toEqual({
        calls: 2,
        inputTokens: 260,
        cachedInputTokens: 40,
        outputTokens: 100,
        totalTokens: 400,
        costMicroUsd: 2_000,
      });
    });

    it('never includes anyone else', async () => {
      const usage = await mine(secondPerson, 'period=month&periods=3');
      expect(usage.totals).toMatchObject({ calls: 1, totalTokens: 200 });
    });

    it('adds up across weeks and months', async () => {
      const usage = await mine(firstPerson, 'period=month&periods=3');
      expect(usage.totals).toMatchObject({ calls: 3, totalTokens: 600, costMicroUsd: 3_000 });
      expect(usage.rows.reduce((sum, row) => sum + row.totalTokens, 0)).toBe(600);
      expect((await mine(firstPerson, 'period=week&periods=1')).totals.calls).toBe(2);
    });

    it('is empty for someone with no calls', async () => {
      const usage = await mine(await new Person(api).signIn(), 'period=week&periods=4');
      expect(usage.rows).toEqual([]);
      expect(usage.totals.totalTokens).toBe(0);
    });

    it('refuses to look up another person by id', async () => {
      const response = await secondPerson.request(
        'GET',
        `/v1/usage?period=day&periods=1&userId=${first.userId}`,
      );
      expect([response.statusCode, errorCode(response)]).toEqual([400, 'VALIDATION_FAILED']);
    });
  });
});
