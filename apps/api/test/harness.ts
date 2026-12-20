import 'reflect-metadata';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { CONSENT_VERSION, practiceStreamEventSchema, type Question } from '@sanvad/contracts';
import { connectDatabase, runMigrations, seedQuestionBank, type Database } from '@sanvad/db';
import { createLogger } from '@sanvad/server';
import { randomInt, randomUUID } from 'node:crypto';
import { Writable } from 'node:stream';
import { loadApiConfig } from '../src/config.js';
import { createApp } from '../src/create-app.js';

export const WEB_ORIGIN = 'http://localhost:3000';
export const ANSWER =
  'I led our billing migration. I split the work into four steps and cut failed payments by 32 percent.';

export type TestApi = {
  app: NestFastifyApplication;
  db: Database;
  logs: string[];
  close: () => Promise<void>;
};
type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

/** Starts the real application against the databases the runner provides. */
export async function startApi(env: Record<string, string> = {}): Promise<TestApi> {
  const config = loadApiConfig({
    NODE_ENV: 'test',
    DATABASE_URL: process.env.DATABASE_URL,
    REDIS_URL: process.env.REDIS_URL,
    AUTH_SECRET: 'a-secret-used-only-by-the-automated-tests',
    AI_EVALUATIONS_PER_MINUTE: '1000',
    AI_USER_DAILY_LIMIT_USD: '100',
    AI_GLOBAL_DAILY_LIMIT_USD: '10000',
    // Lets each test person have their own address, and so their own rate limits.
    TRUSTED_PROXY_HOPS: '1',
    ...env,
  });
  const connection = connectDatabase({ url: config.databaseUrl });
  await runMigrations(connection.db);
  await seedQuestionBank(connection.db);

  const logs: string[] = [];
  const sink = new Writable({
    write: (chunk: Buffer, _encoding, done) => {
      logs.push(chunk.toString());
      done();
    },
  });
  const app = await createApp(
    config,
    createLogger({ service: 'test', level: 'info', pretty: false }, sink),
  );
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return {
    app,
    db: connection.db,
    logs,
    close: async () => {
      await app.close();
      await connection.close();
    },
  };
}

export class Person {
  cookie = '';
  readonly ip = [10, randomInt(256), randomInt(256), randomInt(1, 255)].join('.');

  constructor(
    private readonly api: TestApi,
    readonly email = `person-${randomUUID()}@example.com`,
  ) {}

  async request(
    method: Method,
    url: string,
    payload?: object,
    headers: Record<string, string> = {},
  ) {
    return this.api.app.inject({
      method,
      url,
      headers: {
        origin: WEB_ORIGIN,
        'x-forwarded-for': this.ip,
        ...(this.cookie && { cookie: this.cookie }),
        ...headers,
      },
      ...(payload && { payload }),
    });
  }

  async requestCode(): Promise<string> {
    const seen = this.api.logs.length;
    await this.request('POST', '/api/auth/email-otp/send-verification-otp', {
      email: this.email,
      type: 'sign-in',
    });
    const code = /Sign-in code \(local only\): (\d{6})/.exec(
      this.api.logs.slice(seen).join(''),
    )?.[1];
    if (!code) throw new Error('No sign-in code was sent');
    return code;
  }

  async signIn(): Promise<this> {
    const otp = await this.requestCode();
    const response = await this.request('POST', '/api/auth/sign-in/email-otp', {
      email: this.email,
      otp,
    });
    if (response.statusCode !== 200) throw new Error(`Sign-in failed: ${response.body}`);
    this.cookie = response.cookies
      .map(({ name, value }) => `${name}=${encodeURIComponent(value)}`)
      .join('; ');
    return this;
  }

  async consent(granted = true): Promise<this> {
    await this.request('POST', '/v1/consents', {
      purpose: 'ai_processing',
      granted,
      version: CONSENT_VERSION,
    });
    return this;
  }

  async question(): Promise<Question> {
    return (await this.request('GET', '/v1/practice/questions/next')).json<Question>();
  }

  async submit(input: {
    questionId: string;
    submissionId?: string;
    answer?: string;
    retryOfAttemptId?: string;
  }) {
    const response = await this.request('POST', '/v1/practice/attempts', {
      submissionId: randomUUID(),
      answer: ANSWER,
      hintUsed: false,
      ...input,
    });
    const events = response.body
      .split('\n\n')
      .filter((chunk) => chunk.startsWith('data: '))
      .map((chunk) => practiceStreamEventSchema.parse(JSON.parse(chunk.slice(6))));
    return { response, events, last: events.at(-1) };
  }

  async balance(): Promise<number> {
    return (await this.request('GET', '/v1/credits')).json<{ balance: number }>().balance;
  }
}

export const errorCode = (response: { body: string }): string =>
  (JSON.parse(response.body) as { error: { code: string } }).error.code;
