import {
  coachingListSchema,
  coachingSessionSchema,
  type AnswerCoaching,
  type CoachingQuestionRef,
  type StartCoaching,
  acceptedSchema,
  aiUsageSchema,
  aiUserUsageSchema,
  myUsageSchema,
  attemptPageSchema,
  attemptSchema,
  consentSchema,
  creditsSchema,
  dataExportSchema,
  hintSchema,
  interviewListSchema,
  interviewSchema,
  journeySchema,
  meSchema,
  profileDraftSchema,
  profileSchema,
  progressSchema,
  questionSchema,
  resumeListSchema,
  resumeSchema,
  tailoredResumeListSchema,
  tailoredResumeSchema,
  targetRoleListSchema,
  targetRoleSchema,
  type AiUserUsageQuery,
  type AnswerInterview,
  type MyUsageQuery,
  type Competency,
  type CreateResume,
  type CreateTargetRole,
  type DeleteAccount,
  type PracticeStreamEvent,
  type RecordConsent,
  type StartInterview,
  type SubmitAnswer,
  type TestTopUp,
  type UpdateProfile,
} from '@sanvad/contracts';
import type { z } from 'zod';
import { NetworkError, toApiError } from './errors.js';
import { readPracticeEvents } from './event-stream.js';

export type ApiClientOptions = {
  baseUrl: string;
  /** Defaults to the global fetch. Mobile passes one that can stream. */
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
  /** Extra headers per request. Mobile sends its stored session here; the web relies on cookies. */
  headers?: () => Record<string, string> | Promise<Record<string, string>>;
  credentials?: RequestCredentials;
};
type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

export type ApiClient = ReturnType<typeof createApiClient>;

/** Typed access to every endpoint. Responses are checked against the shared contracts. */
export function createApiClient(options: ApiClientOptions) {
  const doFetch = options.fetch ?? ((url, init) => globalThis.fetch(url, init));

  async function send(method: Method, path: string, body?: object): Promise<Response> {
    const init: RequestInit = {
      method,
      credentials: options.credentials ?? 'include',
      headers: {
        ...(await options.headers?.()),
        ...(body && { 'content-type': 'application/json' }),
      },
      ...(body && { body: JSON.stringify(body) }),
    };
    let response: Response;
    try {
      response = await doFetch(`${options.baseUrl}${path}`, init);
    } catch (cause) {
      throw new NetworkError('The request did not reach the server', { cause });
    }
    if (!response.ok) throw await toApiError(response);
    return response;
  }

  async function call<T>(
    schema: z.ZodType<T>,
    method: Method,
    path: string,
    body?: object,
  ): Promise<T> {
    const response = await send(method, path, body);
    return schema.parse(await response.json());
  }

  return {
    me: () => call(meSchema, 'GET', '/v1/me'),
    saveProfile: (input: UpdateProfile) => call(profileSchema, 'PUT', '/v1/profile', input),
    recordConsent: (input: RecordConsent) => call(consentSchema, 'POST', '/v1/consents', input),
    credits: () => call(creditsSchema, 'GET', '/v1/credits'),
    addTestCredits: (input: TestTopUp) =>
      call(creditsSchema, 'POST', '/v1/credits/test-top-up', input),
    nextQuestion: (competency?: Competency) =>
      call(
        questionSchema,
        'GET',
        `/v1/practice/questions/next${competency ? `?competency=${competency}` : ''}`,
      ),
    hint: (questionId: string) =>
      call(hintSchema, 'GET', `/v1/practice/questions/${questionId}/hint`),
    skipQuestion: async (questionId: string): Promise<void> => {
      await send('POST', `/v1/practice/questions/${questionId}/skip`);
    },
    attempts: (cursor?: string) =>
      call(
        attemptPageSchema,
        'GET',
        `/v1/practice/attempts${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
      ),
    attempt: (id: string) => call(attemptSchema, 'GET', `/v1/practice/attempts/${id}`),
    async *submitAnswer(input: SubmitAnswer): AsyncGenerator<PracticeStreamEvent> {
      yield* readPracticeEvents(await send('POST', '/v1/practice/attempts', input));
    },
    resumes: async () => (await call(resumeListSchema, 'GET', '/v1/resumes')).items,
    addResume: (input: CreateResume) => call(resumeSchema, 'POST', '/v1/resumes', input),
    deleteResume: async (id: string): Promise<void> => {
      await send('DELETE', `/v1/resumes/${id}`);
    },
    draftProfile: (resumeId: string) =>
      call(profileDraftSchema, 'POST', `/v1/resumes/${resumeId}/profile-draft`),
    tailoredResumes: async () =>
      (await call(tailoredResumeListSchema, 'GET', '/v1/tailored-resumes')).items,
    tailorResume: (roleId: string, resumeId: string) =>
      call(tailoredResumeSchema, 'POST', `/v1/roles/${roleId}/tailored-resumes`, { resumeId }),
    deleteTailoredResume: async (id: string): Promise<void> => {
      await send('DELETE', `/v1/tailored-resumes/${id}`);
    },
    roles: async () => (await call(targetRoleListSchema, 'GET', '/v1/roles')).items,
    role: (id: string) => call(targetRoleSchema, 'GET', `/v1/roles/${id}`),
    addRole: (input: CreateTargetRole) => call(targetRoleSchema, 'POST', '/v1/roles', input),
    deleteRole: async (id: string): Promise<void> => {
      await send('DELETE', `/v1/roles/${id}`);
    },
    setTaskDone: async (roleId: string, taskId: string, done: boolean): Promise<void> => {
      await send('PUT', `/v1/roles/${roleId}/tasks/${taskId}`, { done });
    },
    interviews: async () => (await call(interviewListSchema, 'GET', '/v1/interviews')).items,
    interview: (id: string) => call(interviewSchema, 'GET', `/v1/interviews/${id}`),
    startInterview: (input: StartInterview) =>
      call(interviewSchema, 'POST', '/v1/interviews', input),
    answerInterview: (id: string, input: AnswerInterview) =>
      call(interviewSchema, 'POST', `/v1/interviews/${id}/answers`, input),
    finishInterview: (id: string) => call(interviewSchema, 'POST', `/v1/interviews/${id}/finish`),
    deleteInterview: async (id: string): Promise<void> => {
      await send('DELETE', `/v1/interviews/${id}`);
    },
    coachingSessions: async () => (await call(coachingListSchema, 'GET', '/v1/coaching')).items,
    coachingSession: (id: string) => call(coachingSessionSchema, 'GET', `/v1/coaching/${id}`),
    startCoaching: (input: StartCoaching) =>
      call(coachingSessionSchema, 'POST', '/v1/coaching', input),
    answerCoaching: (id: string, input: AnswerCoaching) =>
      call(coachingSessionSchema, 'POST', `/v1/coaching/${id}/answers`, input),
    coachingHint: (id: string, input: CoachingQuestionRef) =>
      call(coachingSessionSchema, 'POST', `/v1/coaching/${id}/hint`, input),
    nextCoachingQuestion: (id: string, input: CoachingQuestionRef) =>
      call(coachingSessionSchema, 'POST', `/v1/coaching/${id}/next`, input),
    finishCoaching: (id: string) =>
      call(coachingSessionSchema, 'POST', `/v1/coaching/${id}/finish`),
    deleteCoaching: async (id: string): Promise<void> => {
      await send('DELETE', `/v1/coaching/${id}`);
    },
    progress: () => call(progressSchema, 'GET', '/v1/progress'),
    journey: () => call(journeySchema, 'GET', '/v1/journey'),
    exportData: () => call(dataExportSchema, 'GET', '/v1/privacy/export'),
    deleteAccount: (input: DeleteAccount) =>
      call(acceptedSchema, 'DELETE', '/v1/privacy/account', input),
    aiUsage: (days: number) => call(aiUsageSchema, 'GET', `/v1/admin/ai-usage?days=${days}`),
    myUsage: ({ period, periods }: MyUsageQuery) =>
      call(myUsageSchema, 'GET', `/v1/usage?period=${period}&periods=${periods}`),
    aiUserUsage: ({ period, periods, userId }: AiUserUsageQuery) => {
      const query = new URLSearchParams({ period, periods: String(periods) });
      if (userId) query.set('userId', userId);
      return call(aiUserUsageSchema, 'GET', `/v1/admin/ai-usage/by-user?${query.toString()}`);
    },
  };
}
