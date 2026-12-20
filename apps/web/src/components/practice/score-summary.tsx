import type { Evaluation } from '@sanvad/contracts';
import { MAX_DIMENSION_SCORE, MIN_DIMENSION_SCORE, RUBRIC_DIMENSIONS } from '@sanvad/domain';
import { Badge } from '@/components/ui/badge';
import { BANDS, DIMENSION_LABELS } from '@sanvad/api-client/labels';

export function ScoreSummary({
  scores,
  overall,
  band,
}: Pick<Evaluation, 'scores' | 'overall' | 'band'>) {
  return (
    <div>
      <div className="flex items-center gap-3">
        <p className="text-3xl font-extrabold tabular-nums">
          {overall}
          <span className="text-base font-medium text-muted-foreground"> / 100</span>
        </p>
        <Badge variant={BANDS[band].tone}>{BANDS[band].label}</Badge>
      </div>
      <ul className="mt-4 space-y-2.5">
        {RUBRIC_DIMENSIONS.map((dimension) => (
          <li
            key={dimension}
            className="grid grid-cols-[6rem_1fr_1.5rem] items-center gap-3 text-sm"
          >
            <span>{DIMENSION_LABELS[dimension]}</span>
            <span
              role="meter"
              aria-label={DIMENSION_LABELS[dimension]}
              aria-valuemin={MIN_DIMENSION_SCORE}
              aria-valuemax={MAX_DIMENSION_SCORE}
              aria-valuenow={scores[dimension]}
              className="grid grid-cols-5 gap-1"
            >
              {Array.from({ length: MAX_DIMENSION_SCORE }, (_, index) => (
                <span
                  key={index}
                  className={`h-2 rounded-sm ${index < scores[dimension] ? 'bg-primary' : 'bg-secondary'}`}
                />
              ))}
            </span>
            <span aria-hidden className="text-right font-semibold tabular-nums">
              {scores[dimension]}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
