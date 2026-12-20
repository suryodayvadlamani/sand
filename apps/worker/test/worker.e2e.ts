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
import { Maintenance } from '../src/jobs/maintenance.js';
import { WorkerModule } from '../src/worker.module.js';

const config = loadBaseConfig({ ...process.env, NODE_ENV: 'test' });
const { auditEvents, creditLedger, practiceAttempts, questions, users, organizations } = schema;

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

/** A person with ten credits and one evaluation that started at the given time. */
async function personWithPendingAttempt(startedAt: Date) {
  const { db } = connection;
  const credits = worker.get(CreditsService);
  const userId = randomUUID();
  const owner = { userId, orgId: `personal-${userId}` };
  await db.insert(users).values({ id: userId, name: 'Test', email: `${userId}@example.com` });
  await db.insert(organizations).values({ id: owner.orgId, name: 'Personal', slug: owner.orgId });
  await credits.grant(owner, { credits: 10, reason: 'Test', idempotencyKey: `test:${userId}` });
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
