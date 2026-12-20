import { overallScore, RUBRIC_DIMENSIONS, scoreBand, type RubricScores } from '@sanvad/domain';

export type ScoredCase = {
  id: string;
  human: RubricScores;
  model: RubricScores;
  costMicroUsd: number;
  latencyMs: number;
};
export type ModelReport = {
  model: string;
  scored: number;
  failed: number;
  /** Mean absolute difference from the human overall score, on the 0 to 100 scale. */
  overallError: number;
  /** Positive when the model is more generous than the human scorer. */
  overallBias: number;
  /** Share of answers placed in the same band as the human scorer, 0 to 1. */
  bandAgreement: number;
  /** Mean absolute difference across the five 1 to 5 dimensions. */
  dimensionError: number;
  costPerAnswerMicroUsd: number;
  medianLatencyMs: number;
};

const mean = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle] ?? Number.NaN;
  return sorted.length % 2 === 1 ? upper : mean([sorted[middle - 1] ?? upper, upper]);
}

/** Compares a model's scores with a person's. Figures are NaN when nothing was scored. */
export function summarize(
  model: string,
  cases: readonly ScoredCase[],
  failed: number,
): ModelReport {
  const differences = cases.map((item) => overallScore(item.model) - overallScore(item.human));
  const dimensionDifferences = cases.flatMap((item) =>
    RUBRIC_DIMENSIONS.map((dimension) => Math.abs(item.model[dimension] - item.human[dimension])),
  );
  const sameBand = cases.filter(
    (item) => scoreBand(overallScore(item.model)) === scoreBand(overallScore(item.human)),
  );
  return {
    model,
    scored: cases.length,
    failed,
    overallError: mean(differences.map(Math.abs)),
    overallBias: mean(differences),
    bandAgreement: sameBand.length / cases.length,
    dimensionError: mean(dimensionDifferences),
    costPerAnswerMicroUsd: Math.round(mean(cases.map((item) => item.costMicroUsd))),
    medianLatencyMs: Math.round(median(cases.map((item) => item.latencyMs))),
  };
}
