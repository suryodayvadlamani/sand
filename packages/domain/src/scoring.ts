export const RUBRIC_DIMENSIONS = [
  'relevance',
  'structure',
  'evidence',
  'depth',
  'clarity',
] as const;
export type RubricDimension = (typeof RUBRIC_DIMENSIONS)[number];
/** Each dimension is scored from 1 (weak) to 5 (excellent). */
export type RubricScores = Record<RubricDimension, number>;

export const MIN_DIMENSION_SCORE = 1;
export const MAX_DIMENSION_SCORE = 5;

const WEIGHTS: RubricScores = {
  relevance: 25,
  structure: 20,
  evidence: 25,
  depth: 20,
  clarity: 10,
};

export type ScoreBand = 'needs_work' | 'developing' | 'solid' | 'strong';

const BANDS: readonly { band: ScoreBand; minimum: number }[] = [
  { band: 'strong', minimum: 80 },
  { band: 'solid', minimum: 60 },
  { band: 'developing', minimum: 35 },
];

/** Weighted rubric score from 0 to 100. Computed in code so the model never does the maths. */
export function overallScore(scores: RubricScores): number {
  const range = MAX_DIMENSION_SCORE - MIN_DIMENSION_SCORE;
  const total = RUBRIC_DIMENSIONS.reduce((sum, dimension) => {
    const score = scores[dimension];
    if (!Number.isFinite(score) || score < MIN_DIMENSION_SCORE || score > MAX_DIMENSION_SCORE) {
      throw new RangeError(`Score for ${dimension} is outside the rubric range`);
    }
    return sum + ((score - MIN_DIMENSION_SCORE) / range) * WEIGHTS[dimension];
  }, 0);
  return Math.round(total);
}

export function scoreBand(overall: number): ScoreBand {
  return BANDS.find(({ minimum }) => overall >= minimum)?.band ?? 'needs_work';
}
