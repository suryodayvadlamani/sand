import { MILESTONES } from '@sanvad/domain';
import { z } from 'zod';
import {
  deliverySchema,
  interviewAverageSchema,
  interviewDimensionSchema,
  interviewKindSchema,
} from './interview.js';
import { studyTopicSchema } from './preparation.js';

const overallSchema = z.number().int().min(0).max(100);

/** An interview that counts: every question was asked and it has a score. */
export const countedInterviewSchema = z.object({
  id: z.uuid(),
  kind: interviewKindSchema,
  endedAt: z.iso.datetime(),
  overall: overallSchema,
  dimensions: z.array(
    z.object({ dimension: interviewDimensionSchema, score: interviewAverageSchema }),
  ),
  delivery: deliverySchema.nullable(),
});
export type CountedInterview = z.infer<typeof countedInterviewSchema>;

export const weakTopicSchema = z.object({
  topic: studyTopicSchema,
  label: z.string(),
  explanation: z.string(),
  answers: z.number().int(),
});

export const roleProgressSchema = z.object({
  roleId: z.uuid(),
  title: z.string(),
  /** Average of the latest counted interviews. Null before the first. */
  readiness: overallSchema.nullable(),
  /** Oldest first, so the first is the baseline. */
  interviews: z.array(countedInterviewSchema),
  /** Finished interviews that ended early or could not be scored. */
  notCounted: z.number().int(),
  weakTopics: z.array(weakTopicSchema),
  topics: z.array(
    z.object({
      topic: studyTopicSchema,
      latest: interviewAverageSchema,
      first: interviewAverageSchema.nullable(),
    }),
  ),
  /** True when any of these scores came from the built-in stand-in instead of a real model. */
  simulated: z.boolean(),
});
export type RoleProgress = z.infer<typeof roleProgressSchema>;

export const progressSchema = z
  .object({ roles: z.array(roleProgressSchema) })
  .meta({ id: 'Progress' });
export type Progress = z.infer<typeof progressSchema>;

const roleRefSchema = z.object({ id: z.uuid(), title: z.string() });
const at = z.iso.datetime();

export const journeyEventSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('joined'), at }),
  z.object({
    kind: z.literal('role_added'),
    at,
    role: roleRefSchema,
    matchPercent: z.number().int(),
    weeks: z.number().int(),
  }),
  z.object({ kind: z.literal('task_done'), at, role: roleRefSchema, text: z.string() }),
  z.object({
    kind: z.literal('interview_done'),
    at,
    role: roleRefSchema,
    interviewId: z.uuid(),
    overall: overallSchema.nullable(),
  }),
  z.object({
    kind: z.literal('coaching_done'),
    at,
    role: roleRefSchema,
    sessionId: z.uuid(),
    topic: studyTopicSchema.nullable(),
    passed: z.boolean().nullable(),
    score: overallSchema,
  }),
  z.object({
    kind: z.literal('answer_scored'),
    at,
    attemptId: z.uuid(),
    question: z.string(),
    overall: overallSchema,
  }),
  z.object({
    kind: z.literal('milestone'),
    at,
    role: roleRefSchema,
    interviewId: z.uuid(),
    milestone: z.enum(MILESTONES),
    value: z.number(),
    from: z.number().nullable(),
    dimension: interviewDimensionSchema.nullable(),
  }),
]);
export type JourneyEvent = z.infer<typeof journeyEventSchema>;

export const journeySchema = z
  .object({
    /** Newest first. */
    events: z.array(journeyEventSchema),
    /** True when older events were left out. */
    truncated: z.boolean(),
  })
  .meta({ id: 'Journey' });
export type Journey = z.infer<typeof journeySchema>;
