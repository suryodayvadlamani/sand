import { scoreBand } from './scoring.js';
import type { StudyTopic } from './study-topics.js';

export const COACHING_LIMITS = {
  questions: 4,
  retestQuestions: 3,
  hintMaxChars: 400,
  /** Earlier wordings of a gap sent along, so a retest aims at what was really missed. */
  gapsToAimAt: 3,
} as const;

/** Every scored try uses one credit, a retry included. */
export const COACHED_ANSWER_COST_CREDITS = 1;

/** These two gather gaps rather than name something to ask about. */
export const canRetest = (topic: StudyTopic): boolean =>
  topic !== 'mock_interview' && topic !== 'other';

/** Scores of each try at one question, oldest first. Empty when it was skipped. */
export type QuestionTries = readonly number[];

const average = (values: readonly number[]): number | null =>
  values.length === 0
    ? null
    : Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);

/** What the first tries averaged, and what the latest ones did. Skipped questions are left out. */
export const coachingScores = (
  questions: readonly QuestionTries[],
): { first: number | null; latest: number | null } => ({
  first: average(questions.flatMap((tries) => tries.slice(0, 1))),
  latest: average(questions.flatMap((tries) => tries.slice(-1))),
});

/**
 * A topic passes when every question was answered and the first tries were solid.
 * Later tries follow feedback on the same question, so they show learning, not knowledge.
 */
export function retestPassed(questions: readonly QuestionTries[]): boolean {
  const { first } = coachingScores(questions);
  if (first === null || questions.some((tries) => tries.length === 0)) return false;
  return ['solid', 'strong'].includes(scoreBand(first));
}
