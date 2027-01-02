import { canRetest, INPUT_LIMITS } from '@sanvad/domain';
import { z } from 'zod';
import {
  interviewKindSchema,
  interviewQuestionKindSchema,
  questionEvaluationSchema,
} from './interview.js';
import { studyTopicSchema } from './preparation.js';

export const startCoachingSchema = z
  .strictObject({
    roleId: z.uuid(),
    kind: interviewKindSchema,
    /** Set for a retest, which asks only about this topic. */
    topic: studyTopicSchema.refine(canRetest, 'This topic cannot be retested.').nullable(),
  })
  .meta({ id: 'StartCoaching' });
export type StartCoaching = z.infer<typeof startCoachingSchema>;

/** Names the question on screen, so a late request can't touch the one after it. */
const questionNumber = z.number().int().min(1);

export const answerCoachingSchema = z
  .strictObject({
    /** Chosen by the client once per answer, so a network retry never charges twice. */
    submissionId: z.uuid(),
    questionNumber,
    answer: z.string().trim().min(INPUT_LIMITS.answerMinChars).max(INPUT_LIMITS.answerMaxChars),
  })
  .meta({ id: 'AnswerCoaching' });
export type AnswerCoaching = z.infer<typeof answerCoachingSchema>;

export const coachingQuestionRefSchema = z
  .strictObject({ questionNumber })
  .meta({ id: 'CoachingQuestionRef' });
export type CoachingQuestionRef = z.infer<typeof coachingQuestionRefSchema>;

const score = z.number().int().min(0).max(100).nullable();

export const coachingSummarySchema = z
  .object({
    id: z.uuid(),
    role: z.object({ id: z.uuid(), title: z.string() }),
    kind: interviewKindSchema,
    /** The topic being retested, or null for ordinary practice. */
    topic: studyTopicSchema.nullable(),
    status: z.enum(['active', 'done']),
    questionCount: z.number().int(),
    /** The question being asked now, or the last one reached. Starts at 1. */
    questionNumber: z.number().int(),
    /** Averages over the answered questions: the first try at each, and the latest. */
    firstScore: score,
    latestScore: score,
    /** Whether a finished retest was passed. Null for anything else. */
    passed: z.boolean().nullable(),
    /** True when local development used the built-in stand-in instead of a real model. */
    simulated: z.boolean(),
    startedAt: z.iso.datetime(),
    endedAt: z.iso.datetime().nullable(),
  })
  .meta({ id: 'CoachingSummary' });
export type CoachingSummary = z.infer<typeof coachingSummarySchema>;
export const coachingListSchema = z
  .object({ items: z.array(coachingSummarySchema) })
  .meta({ id: 'CoachingList' });

export const coachingQuestionSchema = z.object({
  number: z.number().int(),
  kind: interviewQuestionKindSchema,
  text: z.string(),
  /** Null until the person asks for it. */
  hint: z.string().nullable(),
  /** Every try, oldest first. */
  answers: z.array(
    z.object({ id: z.uuid(), text: z.string(), evaluation: questionEvaluationSchema }),
  ),
});
export type CoachingQuestion = z.infer<typeof coachingQuestionSchema>;

/** Questions still to come are never sent, only how many there are. */
export const coachingSessionSchema = z
  .object({ ...coachingSummarySchema.shape, questions: z.array(coachingQuestionSchema) })
  .meta({ id: 'CoachingSession' });
export type CoachingSession = z.infer<typeof coachingSessionSchema>;
