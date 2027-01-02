import type { Attempt, PracticeStreamEvent, Profile, ProfileDraft } from '@sanvad/contracts';
import { describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  createApiClient,
  createDraftStore,
  NetworkError,
  parseProfileForm,
  toProfileFormValues,
} from './index.js';
import { followSubmission, type SubmissionUpdate } from './submission.js';

const id = '0b5ff2c4-6a0f-4a53-9a39-0d5cc9c3c8ad';
const attempt: Attempt = {
  id,
  question: { id, prompt: 'Why?', competency: 'role_fit', difficulty: 'easy' },
  answer: 'Because',
  status: 'evaluated',
  evaluation: null,
  hintUsed: false,
  retryOfAttemptId: null,
  createdAt: '2026-12-20T00:00:00.000Z',
};
const completed: PracticeStreamEvent = { type: 'completed', attempt, creditBalance: 9 };
const input = {
  submissionId: id,
  questionId: id,
  answer: 'A long enough answer to submit.',
  hintUsed: false,
};

const respond = (chunks: Uint8Array[]) =>
  new Response(
    new ReadableStream({
      start: (controller) => {
        chunks.forEach((chunk) => controller.enqueue(chunk));
        controller.close();
      },
    }),
  );

describe('event stream', () => {
  it('survives any split of the bytes, including inside a character', async () => {
    const partial: PracticeStreamEvent = { type: 'partial', feedback: { summary: 'संवाद ₹899' } };
    const text = `: keep-alive\n\n${[partial, completed].map((event) => `data: ${JSON.stringify(event)}\n\n`).join('')}`;
    const single = Array.from(new TextEncoder().encode(text), (byte) => Uint8Array.of(byte));
    const client = createApiClient({ baseUrl: '', fetch: () => Promise.resolve(respond(single)) });
    const events = [];
    for await (const event of client.submitAnswer(input)) events.push(event);
    expect(events).toEqual([partial, completed]);
  });
});

describe('errors', () => {
  it('turns an error body into a typed error', async () => {
    const body = { error: { code: 'RATE_LIMITED', message: 'Slow down', retryAfterSeconds: 7 } };
    const client = createApiClient({
      baseUrl: '',
      fetch: () => Promise.resolve(Response.json(body, { status: 429 })),
    });
    await expect(client.me()).rejects.toMatchObject({ code: 'RATE_LIMITED', retryAfterSeconds: 7 });
  });
  it('tells a lost connection apart from a server error', async () => {
    const client = createApiClient({
      baseUrl: '',
      fetch: () => Promise.reject(new TypeError('offline')),
    });
    await expect(client.me()).rejects.toBeInstanceOf(NetworkError);
  });
});

describe('following a submission', () => {
  /** Plays one scripted reply per submission and records the ids that were sent. */
  function scripted(...replies: (PracticeStreamEvent[] | Error)[]) {
    const sent: string[] = [];
    const client = {
      // eslint-disable-next-line @typescript-eslint/require-await -- matches the client's signature
      async *submitAnswer({ submissionId }: typeof input): AsyncGenerator<PracticeStreamEvent> {
        sent.push(submissionId);
        const reply = replies.shift() ?? [];
        if (reply instanceof Error) throw reply;
        yield* reply;
      },
    };
    const wait = vi.fn(() => Promise.resolve());
    return {
      sent,
      client,
      wait,
      runtime: { wait, isOnline: () => true, untilOnline: () => Promise.resolve() },
    };
  }

  it('sends the same id again after a dropped stream', async () => {
    const { client, sent, runtime } = scripted(
      [{ type: 'started', attemptId: id }],
      new NetworkError('lost'),
      [completed],
    );
    expect((await followSubmission(client, input, () => undefined, runtime)).attempt).toEqual(
      attempt,
    );
    expect(sent).toEqual([id, id, id]);
  });
  it('waits as long as the server asks while it is still working', async () => {
    const busy = new ApiError({
      code: 'ATTEMPT_IN_PROGRESS',
      message: 'Working',
      retryAfterSeconds: 3,
    });
    const { client, wait, runtime } = scripted(busy, [completed]);
    await followSubmission(client, input, () => undefined, runtime);
    expect(wait).toHaveBeenCalledWith(3_000);
  });
  it('does not repeat a refusal', async () => {
    const { client, sent, runtime } = scripted(
      new ApiError({ code: 'INSUFFICIENT_CREDITS', message: 'None left' }),
    );
    await expect(followSubmission(client, input, () => undefined, runtime)).rejects.toMatchObject({
      code: 'INSUFFICIENT_CREDITS',
    });
    expect(sent).toHaveLength(1);
  });
  it('holds the answer until the device is online', async () => {
    const { client, runtime } = scripted([completed]);
    const updates: SubmissionUpdate['status'][] = [];
    let online = false;
    await followSubmission(client, input, (update) => updates.push(update.status), {
      ...runtime,
      isOnline: () => online,
      untilOnline: () => {
        online = true;
        return Promise.resolve();
      },
    });
    expect(updates).toEqual(['waiting_for_network', 'evaluating']);
  });
});

describe('profile form', () => {
  const values = {
    targetRole: 'SRE',
    experienceLevel: 'mid',
    yearsOfExperience: '4',
    skills: 'SQL, , Go ',
    experienceSummary: '',
    currentRole: '',
    projects: '',
    education: '',
  };
  it('turns typed text into a profile', () => {
    expect(parseProfileForm(values)).toMatchObject({
      ok: true,
      profile: { yearsOfExperience: 4, skills: ['SQL', 'Go'] },
    });
  });
  it.each(['', '4.5', 'four', '-1'])('names the years field for "%s"', (yearsOfExperience) => {
    const result = parseProfileForm({ ...values, yearsOfExperience });
    expect(result.ok ? [] : Object.keys(result.errors)).toEqual(['yearsOfExperience']);
  });
  it('fills from a resume but keeps what the resume does not say', () => {
    const profile: Profile = {
      targetRole: 'Product manager',
      experienceLevel: 'mid',
      yearsOfExperience: 4,
      skills: ['SQL'],
      experienceSummary: 'Mine',
      updatedAt: attempt.createdAt,
    };
    const draft: ProfileDraft = {
      currentRole: 'Analyst',
      experienceLevel: 'senior',
      yearsOfExperience: null,
      skills: [],
      experienceSummary: 'From the resume',
      projects: '',
      education: '',
      simulated: false,
    };
    expect(toProfileFormValues(profile, draft)).toMatchObject({
      targetRole: 'Product manager',
      currentRole: 'Analyst',
      experienceLevel: 'senior',
      yearsOfExperience: '4',
      skills: 'SQL',
      experienceSummary: 'From the resume',
    });
  });
});

describe('drafts', () => {
  it('ignores damaged or unavailable storage', async () => {
    const store = (value: string | null) =>
      createDraftStore({
        getItem: () => value,
        setItem: () => {
          throw new Error('full');
        },
        removeItem: () => undefined,
      });
    expect(await store('{bad').load()).toBeNull();
    expect(await store('{"answer":1}').load()).toBeNull();
    await expect(
      store(null).save({
        question: attempt.question,
        answer: '',
        hintUsed: false,
        submissionId: id,
      }),
    ).resolves.toBeUndefined();
  });
});
