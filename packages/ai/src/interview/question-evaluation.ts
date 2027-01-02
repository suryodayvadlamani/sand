import type { QuestionEvaluation } from '@sanvad/contracts';
import {
  dimensionsFor,
  interviewOverall,
  isQuoteFrom,
  unsupportedFigures,
  type InterviewQuestionKind,
  type InterviewScores,
} from '@sanvad/domain';
import type { InterviewScoring } from '../ai-tasks.js';

const MAX_MISSING = 4;
const MAX_TERMS = 3;
const MAX_CHANGES = 3;
const MAX_GAPS = 3;

/**
 * Checks the model's assessment against what the person really said. Quotes that
 * are not in the answer are dropped, and figures they never gave are flagged.
 * Returns null when a score is missing, because the average would mislead.
 */
export function toQuestionEvaluation(
  scoring: InterviewScoring,
  context: { kind: InterviewQuestionKind; answers: readonly string[]; background: string },
): QuestionEvaluation | null {
  const said = context.answers.join('\n');
  const scores = dimensionsFor(context.kind).flatMap((dimension) => {
    const found = scoring.scores.find((score) => score.dimension === dimension);
    if (!found) return [];
    const evidence = found.evidence.trim();
    return [{ ...found, evidence: isQuoteFrom(evidence, said) ? evidence : '' }];
  });
  if (scores.length < dimensionsFor(context.kind).length) return null;
  const byDimension: InterviewScores = Object.fromEntries(
    scores.map(({ dimension, score }) => [dimension, score]),
  );
  const rewrite = scoring.rewrite?.trim();
  const modelAnswer = scoring.modelAnswer?.trim();
  return {
    outcome: scoring.outcome,
    overall: interviewOverall(byDimension) ?? 0,
    scores,
    worked: scoring.worked.trim(),
    missing: scoring.missing.slice(0, MAX_MISSING),
    terms: scoring.terms.filter(({ said: words }) => isQuoteFrom(words, said)).slice(0, MAX_TERMS),
    rewrite: rewrite
      ? {
          text: rewrite,
          changes: scoring.changes.slice(0, MAX_CHANGES),
          unsupportedFigures: unsupportedFigures(rewrite, `${said}\n${context.background}`),
        }
      : null,
    modelAnswer: modelAnswer === undefined || modelAnswer === '' ? null : modelAnswer,
    gaps: scoring.gaps.slice(0, MAX_GAPS),
  };
}
