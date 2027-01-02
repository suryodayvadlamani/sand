import {
  INPUT_LIMITS,
  INTERVIEW_DIMENSIONS,
  INTERVIEW_KINDS,
  INTERVIEW_QUESTION_KINDS,
  MAX_DIMENSION_SCORE,
  MIN_DIMENSION_SCORE,
} from '@sanvad/domain';
import { z } from 'zod';
import { studyTopicSchema } from './preparation.js';

export const interviewKindSchema = z.enum(INTERVIEW_KINDS);
export const interviewQuestionKindSchema = z.enum(INTERVIEW_QUESTION_KINDS);
export const interviewDimensionSchema = z.enum(INTERVIEW_DIMENSIONS);

export const startInterviewSchema = z
  .strictObject({ roleId: z.uuid(), kind: interviewKindSchema })
  .meta({ id: 'StartInterview' });
export type StartInterview = z.infer<typeof startInterviewSchema>;

export const answerInterviewSchema = z
  .strictObject({
    /** Chosen by the client once per answer, so a network retry never answers twice. */
    submissionId: z.uuid(),
    /** Null skips the question. */
    answer: z.string().trim().min(1).max(INPUT_LIMITS.answerMaxChars).nullable(),
  })
  .meta({ id: 'AnswerInterview' });
export type AnswerInterview = z.infer<typeof answerInterviewSchema>;

export const answerOutcomeSchema = z.enum(['strong', 'right_but_unclear', 'partial', 'incorrect']);
export type AnswerOutcome = z.infer<typeof answerOutcomeSchema>;

export const dimensionScoreSchema = z.object({
  dimension: interviewDimensionSchema,
  score: z.number().int().min(MIN_DIMENSION_SCORE).max(MAX_DIMENSION_SCORE),
  /** Words copied from the answer. Empty when none could be verified. */
  evidence: z.string(),
});
export const betterTermSchema = z.object({
  said: z.string(),
  better: z.string(),
  why: z.string(),
});
export const studyGapSchema = z.object({
  topic: studyTopicSchema,
  label: z.string(),
  explanation: z.string(),
});
export type StudyGap = z.infer<typeof studyGapSchema>;

export const questionEvaluationSchema = z.object({
  outcome: answerOutcomeSchema,
  overall: z.number().int().min(0).max(100),
  scores: z.array(dimensionScoreSchema),
  worked: z.string(),
  missing: z.array(z.string()),
  terms: z.array(betterTermSchema),
  /** The person's own answer, reworded. */
  rewrite: z
    .object({
      text: z.string(),
      changes: z.array(z.string()),
      /** Figures the person never gave, which they should check. */
      unsupportedFigures: z.array(z.string()),
    })
    .nullable(),
  modelAnswer: z.string().nullable(),
  gaps: z.array(studyGapSchema),
});
export type QuestionEvaluation = z.infer<typeof questionEvaluationSchema>;

export const interviewNarrativeSchema = z.object({
  headline: z.string(),
  strengths: z.array(z.string()),
  fixFirst: z.array(z.string()),
  nextSteps: z.array(z.string()),
});
export type InterviewNarrative = z.infer<typeof interviewNarrativeSchema>;

export const deliverySchema = z.object({
  wordsPerAnswer: z.number().int(),
  fillersPer100: z.number(),
  hedgesPer100: z.number(),
});
export const interviewAverageSchema = z.number().min(MIN_DIMENSION_SCORE).max(MAX_DIMENSION_SCORE);

export const interviewReportSchema = z.object({
  ...interviewNarrativeSchema.shape,
  /** Null when no answer could be scored. */
  overall: z.number().int().min(0).max(100).nullable(),
  dimensions: z.array(
    z.object({
      dimension: interviewDimensionSchema,
      score: interviewAverageSchema,
      /** The same score in the baseline interview, when there is one to compare with. */
      baseline: interviewAverageSchema.nullable(),
    }),
  ),
  delivery: deliverySchema.nullable(),
  /** Overall score of the first complete mock for this role, unless this is that one. */
  baselineOverall: z.number().int().nullable(),
  isBaseline: z.boolean(),
  questions: z.array(
    z.object({
      number: z.number().int(),
      kind: interviewQuestionKindSchema,
      text: z.string(),
      status: z.enum(['scored', 'skipped', 'not_scored', 'not_answered']),
      evaluation: questionEvaluationSchema.nullable(),
    }),
  ),
});
export type InterviewReport = z.infer<typeof interviewReportSchema>;

/** `scoring` ends in `done`, or in `failed`, which returns the credits and can be tried again. */
export const interviewStatusSchema = z.enum(['active', 'scoring', 'done', 'failed']);
export type InterviewStatus = z.infer<typeof interviewStatusSchema>;

export const interviewSummarySchema = z
  .object({
    id: z.uuid(),
    role: z.object({ id: z.uuid(), title: z.string(), company: z.string() }),
    kind: interviewKindSchema,
    status: interviewStatusSchema,
    questionCount: z.number().int(),
    /** The question being asked now, or the last one reached. Starts at 1. */
    questionNumber: z.number().int(),
    overall: z.number().int().nullable(),
    /** True when local development used the built-in stand-in instead of a real model. */
    simulated: z.boolean(),
    startedAt: z.iso.datetime(),
    endedAt: z.iso.datetime().nullable(),
  })
  .meta({ id: 'InterviewSummary' });
export type InterviewSummary = z.infer<typeof interviewSummarySchema>;
export const interviewListSchema = z
  .object({ items: z.array(interviewSummarySchema) })
  .meta({ id: 'InterviewList' });

export const interviewTurnSchema = z.object({
  id: z.uuid(),
  speaker: z.enum(['interviewer', 'candidate']),
  text: z.string(),
  questionNumber: z.number().int(),
  skipped: z.boolean(),
});
export type InterviewTurn = z.infer<typeof interviewTurnSchema>;

/** Questions still to come are never sent, only how many there are. */
export const interviewSchema = z
  .object({
    ...interviewSummarySchema.shape,
    turns: z.array(interviewTurnSchema),
    report: interviewReportSchema.nullable(),
  })
  .meta({ id: 'Interview' });
export type Interview = z.infer<typeof interviewSchema>;
