import type { Evaluation, PartialFeedback } from '@sanvad/contracts';
import { Alert } from '@/components/ui/alert';
import { ScoreSummary } from './score-summary';

function Points({
  title,
  items,
  ordered = false,
}: {
  title: string;
  items: string[] | undefined;
  ordered?: boolean;
}) {
  if (!items?.length) return null;
  const List = ordered ? 'ol' : 'ul';
  return (
    <section>
      <h3 className="font-semibold">{title}</h3>
      <List
        className={`mt-2 space-y-1.5 pl-5 ${ordered ? 'list-decimal' : 'list-disc'} marker:text-muted-foreground`}
      >
        {items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </List>
    </section>
  );
}

/** Written feedback. Renders whatever has arrived, so it works while streaming too. */
export function FeedbackText({ feedback }: { feedback: PartialFeedback }) {
  return (
    <div className="space-y-6">
      {feedback.summary && <p className="text-lg leading-relaxed">{feedback.summary}</p>}
      <Points title="What worked" items={feedback.strengths} />
      <Points title="What was missing" items={feedback.gaps} />
      <Points title="A stronger version" items={feedback.betterAnswerOutline} ordered />
      {feedback.retryHint && (
        <p className="rounded-md border-l-4 border-accent bg-muted p-4">
          <strong>Change next time:</strong> {feedback.retryHint}
        </p>
      )}
    </div>
  );
}

export function FullFeedback({ evaluation }: { evaluation: Evaluation }) {
  return (
    <div className="space-y-8">
      {evaluation.simulated && (
        <Alert>
          This is simulated feedback for local testing. No AI model read the answer, so ignore the
          scores.
        </Alert>
      )}
      <ScoreSummary {...evaluation} />
      <FeedbackText feedback={evaluation} />
    </div>
  );
}
