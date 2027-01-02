import type { InterviewReport } from '@sanvad/contracts';
import {
  deliveryOf,
  INTERVIEW_DIMENSIONS,
  questionResults,
  questionStatus,
  summarizeInterview,
} from '@sanvad/domain';
import type { InterviewRecord } from './interview.repository.js';

/** Every score in an interview, averaged over its questions. */
export const summaryOf = ({ questions, turns }: InterviewRecord) =>
  summarizeInterview(questionResults(questions, turns));

/** Counted from what the person wrote, leaving skips out. */
export const deliveryIn = (turns: InterviewRecord['turns']) =>
  deliveryOf(
    turns
      .filter(({ speaker, skipped }) => speaker === 'candidate' && !skipped)
      .map(({ text }) => text),
  );

/** Puts a finished interview's report together. All averages and counts are worked out here. */
export function toReport(
  record: InterviewRecord,
  baseline: InterviewRecord | undefined,
): InterviewReport {
  const { interview, questions, turns } = record;
  const isBaseline = baseline?.interview.id === interview.id;
  // An interview can't be measured against one that came after it.
  const earlier =
    baseline && !isBaseline && baseline.interview.createdAt < interview.createdAt
      ? baseline
      : undefined;
  const { dimensions } = summaryOf(record);
  const before = earlier && summaryOf(earlier).dimensions;
  const narrative = interview.narrative ?? {
    headline: '',
    strengths: [],
    fixFirst: [],
    nextSteps: [],
  };
  return {
    ...narrative,
    overall: interview.overall,
    dimensions: INTERVIEW_DIMENSIONS.flatMap((dimension) => {
      const score = dimensions[dimension];
      return score === undefined ? [] : { dimension, score, baseline: before?.[dimension] ?? null };
    }),
    delivery: deliveryIn(turns),
    baselineOverall: earlier?.interview.overall ?? null,
    isBaseline,
    questions: questions
      .filter(({ position }) => position <= interview.questionIndex)
      .map((question) => ({
        number: question.position + 1,
        kind: question.kind,
        text: question.text,
        status: questionStatus(question, turns),
        evaluation: question.evaluation,
      })),
  };
}
