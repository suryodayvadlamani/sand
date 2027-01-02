import { z } from 'zod';
import { createDocument, type ZodOpenApiResponsesObject } from 'zod-openapi';
import {
  answerCoachingSchema,
  coachingListSchema,
  coachingQuestionRefSchema,
  coachingSessionSchema,
  startCoachingSchema,
} from './coaching.js';
import {
  acceptedSchema,
  aiUsageQuerySchema,
  aiUsageSchema,
  aiUserUsageQuerySchema,
  aiUserUsageSchema,
  creditsSchema,
  testTopUpSchema,
  myUsageQuerySchema,
  myUsageSchema,
  dataExportSchema,
  deleteAccountSchema,
} from './account.js';
import { errorBodySchema } from './errors.js';
import {
  answerInterviewSchema,
  interviewListSchema,
  interviewSchema,
  startInterviewSchema,
} from './interview.js';
import {
  attemptPageSchema,
  attemptSchema,
  hintSchema,
  listAttemptsQuerySchema,
  nextQuestionQuerySchema,
  practiceStreamEventSchema,
  questionSchema,
  submitAnswerSchema,
} from './practice.js';
import {
  createResumeSchema,
  createTailoredResumeSchema,
  createTargetRoleSchema,
  profileDraftSchema,
  resumeListSchema,
  resumeSchema,
  tailoredResumeListSchema,
  tailoredResumeSchema,
  targetRoleListSchema,
  targetRoleSchema,
  updatePlanTaskSchema,
} from './preparation.js';
import {
  consentSchema,
  meSchema,
  profileSchema,
  recordConsentSchema,
  updateProfileSchema,
} from './profile.js';
import { journeySchema, progressSchema } from './progress.js';

const errors: ZodOpenApiResponsesObject = {
  default: {
    description: 'Any failure, with a stable error code',
    content: { 'application/json': { schema: errorBodySchema } },
  },
};
const ok = (schema: z.ZodType, description = 'Success'): ZodOpenApiResponsesObject => ({
  '200': { description, content: { 'application/json': { schema } } },
  ...errors,
});
const noContent: ZodOpenApiResponsesObject = { '204': { description: 'Done' }, ...errors };
const body = (schema: z.ZodType) => ({ content: { 'application/json': { schema } } });
const idPath = { path: z.object({ id: z.uuid() }) };

/** OpenAPI 3.1 description of the public API, generated from the same schemas that validate it. */
export const buildOpenApiDocument = (): ReturnType<typeof createDocument> =>
  createDocument({
    openapi: '3.1.0',
    info: { title: 'Sanvad API', version: '1.0.0' },
    servers: [{ url: 'http://localhost:4000', description: 'Local' }],
    security: [{ session: [] }],
    components: {
      securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: 'sanvad.session_token' } },
    },
    paths: {
      '/v1/me': {
        get: { summary: 'Signed-in person, profile and balance', responses: ok(meSchema) },
      },
      '/v1/profile': {
        put: {
          summary: 'Create or replace the profile',
          requestBody: body(updateProfileSchema),
          responses: ok(profileSchema),
        },
      },
      '/v1/consents': {
        post: {
          summary: 'Record a consent decision',
          requestBody: body(recordConsentSchema),
          responses: ok(consentSchema),
        },
      },
      '/v1/practice/questions/next': {
        get: {
          summary: 'Next practice question',
          requestParams: { query: nextQuestionQuerySchema },
          responses: ok(questionSchema),
        },
      },
      '/v1/practice/questions/{id}/hint': {
        get: { summary: 'Hint for a question', requestParams: idPath, responses: ok(hintSchema) },
      },
      '/v1/practice/questions/{id}/skip': {
        post: { summary: 'Skip a question', requestParams: idPath, responses: noContent },
      },
      '/v1/practice/attempts': {
        get: {
          summary: 'Past attempts, newest first',
          requestParams: { query: listAttemptsQuerySchema },
          responses: ok(attemptPageSchema),
        },
        post: {
          summary: 'Submit an answer and stream its feedback',
          requestBody: body(submitAnswerSchema),
          responses: {
            '200': {
              description: 'Server-sent events; each data line is a PracticeStreamEvent',
              content: { 'text/event-stream': { schema: practiceStreamEventSchema } },
            },
            ...errors,
          },
        },
      },
      '/v1/practice/attempts/{id}': {
        get: { summary: 'One attempt', requestParams: idPath, responses: ok(attemptSchema) },
      },
      '/v1/resumes': {
        get: { summary: 'Resume library, newest first', responses: ok(resumeListSchema) },
        post: {
          summary: 'Add the text of a resume',
          requestBody: body(createResumeSchema),
          responses: ok(resumeSchema),
        },
      },
      '/v1/resumes/{id}': {
        delete: { summary: 'Delete a resume', requestParams: idPath, responses: noContent },
      },
      '/v1/resumes/{id}/profile-draft': {
        post: {
          summary: 'Read profile details from a resume. Nothing is saved',
          requestParams: idPath,
          responses: ok(profileDraftSchema),
        },
      },
      '/v1/roles': {
        get: { summary: 'Roles being prepared for', responses: ok(targetRoleListSchema) },
        post: {
          summary: 'Analyse a role and create its prep plan',
          requestBody: body(createTargetRoleSchema),
          responses: ok(targetRoleSchema),
        },
      },
      '/v1/roles/{id}': {
        get: {
          summary: 'One role with its plan',
          requestParams: idPath,
          responses: ok(targetRoleSchema),
        },
        delete: {
          summary: 'Delete a role with its plan, interviews and tailored resumes',
          requestParams: idPath,
          responses: noContent,
        },
      },
      '/v1/roles/{id}/tasks/{taskId}': {
        put: {
          summary: 'Mark a plan task done or not done',
          requestParams: { path: z.object({ id: z.uuid(), taskId: z.uuid() }) },
          requestBody: body(updatePlanTaskSchema),
          responses: noContent,
        },
      },
      '/v1/roles/{id}/tailored-resumes': {
        post: {
          summary: 'Write a version of a resume for this role, from what the resume says',
          requestParams: idPath,
          requestBody: body(createTailoredResumeSchema),
          responses: ok(tailoredResumeSchema),
        },
      },
      '/v1/tailored-resumes': {
        get: {
          summary: 'Tailored resumes for every role, newest first',
          responses: ok(tailoredResumeListSchema),
        },
      },
      '/v1/tailored-resumes/{id}': {
        delete: {
          summary: 'Delete a tailored resume',
          requestParams: idPath,
          responses: noContent,
        },
      },
      '/v1/interviews': {
        get: { summary: 'Mock interviews, newest first', responses: ok(interviewListSchema) },
        post: {
          summary: 'Start a mock interview. Holds its credits until it is scored',
          requestBody: body(startInterviewSchema),
          responses: ok(interviewSchema),
        },
      },
      '/v1/interviews/{id}': {
        get: {
          summary: 'One interview, with its report once scored',
          requestParams: idPath,
          responses: ok(interviewSchema),
        },
        delete: {
          summary: 'Delete an interview. An unfinished one gives its credits back',
          requestParams: idPath,
          responses: noContent,
        },
      },
      '/v1/interviews/{id}/answers': {
        post: {
          summary: 'Answer or skip, and get the interviewer’s next words',
          requestParams: idPath,
          requestBody: body(answerInterviewSchema),
          responses: ok(interviewSchema),
        },
      },
      '/v1/interviews/{id}/finish': {
        post: {
          summary: 'End early, or try again to score an interview that failed',
          requestParams: idPath,
          responses: ok(interviewSchema),
        },
      },
      '/v1/coaching': {
        get: { summary: 'Coached practice, newest first', responses: ok(coachingListSchema) },
        post: {
          summary: 'Start coached practice for a role, or a retest of one topic',
          requestBody: body(startCoachingSchema),
          responses: ok(coachingSessionSchema),
        },
      },
      '/v1/coaching/{id}': {
        get: {
          summary: 'One practice session with its feedback',
          requestParams: idPath,
          responses: ok(coachingSessionSchema),
        },
        delete: {
          summary: 'Delete a practice session',
          requestParams: idPath,
          responses: noContent,
        },
      },
      '/v1/coaching/{id}/answers': {
        post: {
          summary: 'Answer the current question, or try it again. Uses one credit',
          requestParams: idPath,
          requestBody: body(answerCoachingSchema),
          responses: ok(coachingSessionSchema),
        },
      },
      '/v1/coaching/{id}/hint': {
        post: {
          summary: 'Show the hint for the current question',
          requestParams: idPath,
          requestBody: body(coachingQuestionRefSchema),
          responses: ok(coachingSessionSchema),
        },
      },
      '/v1/coaching/{id}/next': {
        post: {
          summary: 'Move on from a question, answered or not. The last one ends the session',
          requestParams: idPath,
          requestBody: body(coachingQuestionRefSchema),
          responses: ok(coachingSessionSchema),
        },
      },
      '/v1/coaching/{id}/finish': {
        post: {
          summary: 'End a practice session early',
          requestParams: idPath,
          responses: ok(coachingSessionSchema),
        },
      },
      '/v1/progress': {
        get: {
          summary: 'Readiness, scores over time and weak topics for each role',
          responses: ok(progressSchema),
        },
      },
      '/v1/journey': {
        get: { summary: 'What has been done so far, newest first', responses: ok(journeySchema) },
      },
      '/v1/credits': {
        get: { summary: 'Credit balance and recent entries', responses: ok(creditsSchema) },
      },
      '/v1/credits/test-top-up': {
        post: {
          summary: 'Add free test credits (not found in production)',
          requestBody: body(testTopUpSchema),
          responses: ok(creditsSchema),
        },
      },
      '/v1/privacy/export': {
        get: { summary: 'Download my data', responses: ok(dataExportSchema) },
      },
      '/v1/privacy/account': {
        delete: {
          summary: 'Delete my account and data',
          requestBody: body(deleteAccountSchema),
          responses: {
            '202': {
              description: 'Deletion queued',
              content: { 'application/json': { schema: acceptedSchema } },
            },
            ...errors,
          },
        },
      },
      '/v1/admin/ai-usage': {
        get: {
          summary: 'AI cost and usage (admin only)',
          requestParams: { query: aiUsageQuerySchema },
          responses: ok(aiUsageSchema),
        },
      },
      '/v1/usage': {
        get: {
          summary: 'Your own AI tokens and cost per day, week or month',
          requestParams: { query: myUsageQuerySchema },
          responses: ok(myUsageSchema),
        },
      },
      '/v1/admin/ai-usage/by-user': {
        get: {
          summary: 'Tokens and cost per person per day, week or month (admin only)',
          requestParams: { query: aiUserUsageQuerySchema },
          responses: ok(aiUserUsageSchema),
        },
      },
    },
  });
