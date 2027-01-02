import { OUTCOMES } from '@sanvad/api-client/labels';
import type { QuestionEvaluation } from '@sanvad/contracts';
import { Assessment } from '@/components/interviews/question-feedback';
import { StudyLink } from '@/components/study-link';
import { Badge } from '@/components/ui/badge';

/** Feedback on one try. `before` is the score of the try it followed. */
export function AnswerFeedback({
  evaluation,
  before,
}: {
  evaluation: QuestionEvaluation;
  before: number | null;
}) {
  const { outcome, overall, gaps } = evaluation;
  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-3xl font-extrabold tabular-nums">
            {overall}
            <span className="text-base font-medium text-muted-foreground"> / 100</span>
          </p>
          <Badge variant={OUTCOMES[outcome].tone}>{OUTCOMES[outcome].label}</Badge>
        </div>
        {before !== null && (
          <p className="mt-2 text-sm text-muted-foreground">
            Your try before this scored {before}.
          </p>
        )}
      </div>
      <Assessment evaluation={evaluation} />
      {gaps.length > 0 && (
        <section>
          <h3 className="mb-2 font-semibold">Learn this</h3>
          <ul className="space-y-3">
            {gaps.map(({ topic, label, explanation }, index) => (
              <li key={index}>
                <p className="font-semibold">{label}</p>
                <p className="text-sm">{explanation}</p>
                <StudyLink topic={topic} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
