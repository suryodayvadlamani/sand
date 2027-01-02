import 'reflect-metadata';
import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  connectDatabase,
  runMigrations,
  schema,
  seedQuestionBank,
  type DatabaseConnection,
} from '@sanvad/db';
import { createLogger, CreditsService, JobQueue, loadBaseConfig } from '@sanvad/server';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { InterviewScorer } from '../src/jobs/interview-scorer.js';
import { Maintenance } from '../src/jobs/maintenance.js';
import { WorkerModule } from '../src/worker.module.js';

const config = loadBaseConfig({ ...process.env, NODE_ENV: 'test' });
const {
  auditEvents,
  creditLedger,
  interviewQuestions,
  interviews,
  interviewTurns,
  organizations,
  practiceAttempts,
  questions,
  targetRoles,
  users,
} = schema;

let worker: INestApplicationContext;
let connection: DatabaseConnection;
beforeAll(async () => {
  connection = connectDatabase({ url: config.databaseUrl });
  await runMigrations(connection.db);
  await seedQuestionBank(connection.db);
  const logger = createLogger({ service: 'test', level: 'silent', pretty: false });
  worker = await NestFactory.createApplicationContext(WorkerModule.forRoot(config, logger), {
    logger: false,
    abortOnError: false,
  });
});
afterAll(async () => {
  await worker.close();
  await connection.close();
});

async function personWithTenCredits() {
  const { db } = connection;
  const credits = worker.get(CreditsService);
  const userId = randomUUID();
  const owner = { userId, orgId: `personal-${userId}` };
  await db.insert(users).values({ id: userId, name: 'Test', email: `${userId}@example.com` });
  await db.insert(organizations).values({ id: owner.orgId, name: 'Personal', slug: owner.orgId });
  await credits.grant(owner, { credits: 10, reason: 'Test', idempotencyKey: `test:${userId}` });
  return { owner, credits };
}

/** A person with ten credits and one evaluation that started at the given time. */
async function personWithPendingAttempt(startedAt: Date) {
  const { db } = connection;
  const { owner, credits } = await personWithTenCredits();
  const [question] = await db.select().from(questions).limit(1);
  const { reservationId } = await db.transaction((tx) =>
    credits.reserve(tx, owner, { credits: 1, reason: 'Test' }),
  );
  await db.insert(practiceAttempts).values({
    ...owner,
    submissionId: randomUUID(),
    questionId: question!.id,
    answer: 'An answer',
    hintUsed: false,
    reservationId,
    startedAt,
  });
  return { ...owner, credits };
}

/** Five questions, of which the person reached three. Null is a skip. */
async function personWithFinishedInterview(
  answers: (string | null)[],
  scoringStartedAt = new Date(),
) {
  const { db } = connection;
  const { owner, credits } = await personWithTenCredits();
  const [role] = await db
    .insert(targetRoles)
    .values({
      ...owner,
      title: 'Senior PM',
      company: '',
      summary: '',
      jobDescription: '',
      requiredSkills: [],
      niceToHave: [],
      rounds: [],
      weekThemes: [],
      simulated: true,
    })
    .returning();
  const { reservationId } = await db.transaction((tx) =>
    credits.reserve(tx, owner, { credits: 5, reason: 'Test' }),
  );
  const [interview] = await db
    .insert(interviews)
    .values({
      ...owner,
      roleId: role!.id,
      kind: 'mixed',
      status: 'scoring',
      questionIndex: answers.length - 1,
      reservationId,
      simulated: true,
      scoringStartedAt,
    })
    .returning();
  const shared = { ...owner, interviewId: interview!.id };
  await db.insert(interviewQuestions).values(
    Array.from({ length: 5 }, (_, position) => ({
      ...shared,
      position,
      kind: position % 2 === 0 ? ('behavioural' as const) : ('technical' as const),
      topic: 'other' as const,
      text: `Question ${position}`,
      lookFor: [],
    })),
  );
  await db.insert(interviewTurns).values(
    answers.map((answer, position) => ({
      ...shared,
      position,
      questionIndex: position,
      speaker: 'candidate' as const,
      text: answer ?? 'Skip',
      skipped: answer === null,
    })),
  );
  const read = async () =>
    (await db.select().from(interviews).where(eq(interviews.id, shared.interviewId)))[0]!;
  return { id: shared.interviewId, read, balance: () => credits.balance(owner.userId) };
}

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);

describe('recovering stale attempts', () => {
  it('returns the credit once for work a crash abandoned', async () => {
    const person = await personWithPendingAttempt(minutesAgo(11));
    expect(await person.credits.balance(person.userId)).toBe(9);
    await worker.get(Maintenance).recoverStaleAttempts();
    await worker.get(Maintenance).recoverStaleAttempts();
    expect(await person.credits.balance(person.userId)).toBe(10);
  });
  it('leaves running work alone', async () => {
    const person = await personWithPendingAttempt(minutesAgo(1));
    await worker.get(Maintenance).recoverStaleAttempts();
    expect(await person.credits.balance(person.userId)).toBe(9);
  });
});

describe('scoring an interview', () => {
  it('charges for the questions it scored and returns the rest, once', async () => {
    const interview = await personWithFinishedInterview(['I cut costs by 20 percent.', null, 'Hm']);
    expect(await interview.balance()).toBe(5);
    const scorer = worker.get(InterviewScorer);
    expect(await scorer.score(interview.id)).toBe('scored');
    expect(await scorer.score(interview.id)).toBe('nothing_to_do');
    await scorer.giveUp(interview.id);
    expect(await interview.read()).toMatchObject({ status: 'done', overall: 28 });
    expect(await interview.balance()).toBe(8);
  });
  it('charges nothing when every question was skipped', async () => {
    const interview = await personWithFinishedInterview([null, null]);
    await worker.get(InterviewScorer).score(interview.id);
    expect(await interview.read()).toMatchObject({ status: 'done', overall: 0 });
    expect(await interview.balance()).toBe(10);
  });
  it('returns the credits when it gives up', async () => {
    const interview = await personWithFinishedInterview(['An answer']);
    await worker.get(InterviewScorer).giveUp(interview.id);
    await worker.get(InterviewScorer).giveUp(interview.id);
    expect(await interview.read()).toMatchObject({ status: 'failed' });
    expect(await interview.balance()).toBe(10);
  });
  it('recovers scoring that a crash abandoned, and leaves running work alone', async () => {
    const lost = await personWithFinishedInterview(['An answer'], minutesAgo(11));
    const running = await personWithFinishedInterview(['An answer'], minutesAgo(1));
    await worker.get(Maintenance).recoverStaleInterviews();
    await worker.get(Maintenance).recoverStaleInterviews();
    expect([(await lost.read()).status, await lost.balance()]).toEqual(['failed', 10]);
    expect([(await running.read()).status, await running.balance()]).toEqual(['scoring', 5]);
  });
});

describe('deleting an account', () => {
  it('erases every row through the queue and keeps an audit record', async () => {
    const { db } = connection;
    const { userId } = await personWithPendingAttempt(minutesAgo(1));
    const queue = new JobQueue(config);
    await queue.deleteAccount(userId);
    await queue.onModuleDestroy();
    await vi.waitFor(async () => {
      expect(await db.$count(users, eq(users.id, userId))).toBe(0);
    }, 10_000);
    expect(await db.$count(creditLedger, eq(creditLedger.userId, userId))).toBe(0);
    expect(await db.$count(practiceAttempts, eq(practiceAttempts.userId, userId))).toBe(0);
    expect(await db.$count(organizations, eq(organizations.id, `personal-${userId}`))).toBe(0);
    expect(await db.$count(auditEvents, eq(auditEvents.subjectId, userId))).toBe(1);
  });
});
