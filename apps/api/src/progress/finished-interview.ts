import {
  questionStatus,
  type FinishedInterview,
  type InterviewScores,
  type StudyTopic,
} from '@sanvad/domain';
import { deliveryIn, summaryOf } from '../interview/interview-report.js';
import type { InterviewRecord } from '../interview/interview.repository.js';

const average = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length;
const oneDecimal = (value: number): number => Math.round(value * 10) / 10;

function correctnessByTopic({ questions }: InterviewRecord): FinishedInterview['topics'] {
  const scores = new Map<StudyTopic, number[]>();
  for (const { kind, topic, evaluation } of questions) {
    const score = evaluation?.scores.find(({ dimension }) => dimension === 'correctness')?.score;
    if (kind !== 'technical' || topic === 'other' || score === undefined) continue;
    scores.set(topic, [...(scores.get(topic) ?? []), score]);
  }
  return Object.fromEntries(
    [...scores].map(([topic, values]) => [topic, oneDecimal(average(values))]),
  );
}

export type DatedInterview = FinishedInterview & {
  endedAt: Date;
  record: InterviewRecord;
  dimensions: InterviewScores;
};

/** What a finished interview adds to someone's progress. */
export function toFinished(record: InterviewRecord): DatedInterview {
  const { interview, questions, turns } = record;
  return {
    id: interview.id,
    complete: interview.questionIndex === questions.length - 1,
    overall: interview.overall,
    dimensions: summaryOf(record).dimensions,
    delivery: deliveryIn(turns),
    gaps: questions
      .filter((question) => questionStatus(question, turns) === 'scored')
      .flatMap(({ position, evaluation }) =>
        (evaluation?.gaps ?? []).map((gap) => ({ ...gap, question: position })),
      ),
    topics: correctnessByTopic(record),
    endedAt: interview.endedAt ?? interview.createdAt,
    record,
  };
}
