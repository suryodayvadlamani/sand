import { INTERVIEW_DIMENSION_LABELS, INTERVIEW_GROUP_LABELS } from '@sanvad/api-client/labels';
import {
  INTERVIEW_DIMENSION_GROUPS,
  MAX_DIMENSION_SCORE,
  MIN_DIMENSION_SCORE,
  type InterviewDimension,
  type InterviewDimensionGroup,
} from '@sanvad/domain';
import { Card, CardTitle } from '@/components/ui/card';

const GROUPS = Object.keys(INTERVIEW_DIMENSION_GROUPS) as InterviewDimensionGroup[];
const percent = (score: number): string => `${(score / MAX_DIMENSION_SCORE) * 100}%`;

/** A score from 1 to 5, with a line marking an earlier one to compare with. */
export function ScoreBar({
  label,
  score,
  earlier,
  earlierLabel = 'Baseline',
}: {
  label: string;
  score: number;
  earlier: number | null;
  earlierLabel?: string;
}) {
  return (
    <div>
      <div className="flex justify-between gap-3 text-sm">
        <span>{label}</span>
        <span className="font-semibold tabular-nums">{score.toFixed(1)}</span>
      </div>
      <div className="relative mt-1.5">
        <div
          role="meter"
          aria-label={label}
          aria-valuemin={MIN_DIMENSION_SCORE}
          aria-valuemax={MAX_DIMENSION_SCORE}
          aria-valuenow={score}
          className="h-2 overflow-hidden rounded-sm bg-secondary"
        >
          <div className="h-full bg-primary" style={{ width: percent(score) }} />
        </div>
        {earlier !== null && (
          <span
            aria-hidden
            className="absolute -top-1 h-4 w-0.5 bg-foreground"
            style={{ left: percent(earlier) }}
          />
        )}
      </div>
      {earlier !== null && (
        <p className="mt-1 text-xs text-muted-foreground">
          {earlierLabel} {earlier.toFixed(1)}
        </p>
      )}
    </div>
  );
}

/** Interview scores in one card per group. */
export function ScoreGroups({
  scores,
}: {
  scores: { dimension: InterviewDimension; score: number; baseline: number | null }[];
}) {
  return (
    <div className="grid items-start gap-6 md:grid-cols-3">
      {GROUPS.map((group) => {
        const members: readonly InterviewDimension[] = INTERVIEW_DIMENSION_GROUPS[group];
        const rows = scores.filter(({ dimension }) => members.includes(dimension));
        if (rows.length === 0) return null;
        return (
          <Card key={group} className="space-y-4">
            <CardTitle>{INTERVIEW_GROUP_LABELS[group]}</CardTitle>
            {rows.map(({ dimension, score, baseline }) => (
              <ScoreBar
                key={dimension}
                label={INTERVIEW_DIMENSION_LABELS[dimension]}
                score={score}
                earlier={baseline}
              />
            ))}
          </Card>
        );
      })}
    </div>
  );
}
