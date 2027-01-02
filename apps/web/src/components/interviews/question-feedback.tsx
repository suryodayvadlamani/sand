import { INTERVIEW_DIMENSION_LABELS } from '@sanvad/api-client/labels';
import type { InterviewTurn, QuestionEvaluation } from '@sanvad/contracts';
import type { ReactNode } from 'react';
import { Alert } from '@/components/ui/alert';

/** What was said about one question, and what the assessment made of it. */
export function QuestionFeedback({
  turns,
  evaluation,
}: {
  turns: InterviewTurn[];
  evaluation: QuestionEvaluation | null;
}) {
  // The interviewer's first words are the question itself, which the heading already shows.
  const conversation = turns.slice(1);
  return (
    <div className="mt-5 space-y-6 border-t pt-5">
      {conversation.length > 0 && (
        <Part title="What was said">
          <ul className="space-y-3">
            {conversation.map(({ id, speaker, text }) => (
              <li key={id}>
                <span className="text-sm font-semibold text-muted-foreground">
                  {speaker === 'candidate' ? 'You' : 'Interviewer'}
                </span>
                <p className="break-words whitespace-pre-wrap">{text}</p>
              </li>
            ))}
          </ul>
        </Part>
      )}
      {evaluation && <Assessment evaluation={evaluation} />}
    </div>
  );
}

/** Everything the assessor said about one answer. */
export function Assessment({ evaluation }: { evaluation: QuestionEvaluation }) {
  const { scores, worked, missing, terms, rewrite, modelAnswer } = evaluation;
  return (
    <>
      <Part title="Scores">
        <ul className="divide-y text-sm">
          {scores.map(({ dimension, score, evidence }) => (
            <li key={dimension} className="grid gap-x-4 gap-y-1 py-2 sm:grid-cols-[10rem_2rem_1fr]">
              <span>{INTERVIEW_DIMENSION_LABELS[dimension]}</span>
              <span className="font-semibold tabular-nums">{score}</span>
              {evidence && <q className="text-muted-foreground">{evidence}</q>}
            </li>
          ))}
        </ul>
      </Part>
      {worked && (
        <Part title="What worked">
          <p>{worked}</p>
        </Part>
      )}
      {missing.length > 0 && (
        <Part title="What was missing">
          <List items={missing} />
        </Part>
      )}
      {terms.length > 0 && (
        <Part title="Say it the way interviewers expect">
          <ul className="list-disc space-y-1.5 pl-5 marker:text-muted-foreground">
            {terms.map(({ said, better, why }, index) => (
              <li key={index}>
                Instead of <q>{said}</q>, say <strong>{better}</strong>. {why}
              </li>
            ))}
          </ul>
        </Part>
      )}
      {rewrite && (
        <Part title="Your answer, reworded">
          <p className="rounded-md border-l-4 border-accent bg-muted p-4 whitespace-pre-wrap">
            {rewrite.text}
          </p>
          {rewrite.unsupportedFigures.length > 0 && (
            <Alert className="mt-3">
              Check these figures, which are not in your answer or profile:{' '}
              {rewrite.unsupportedFigures.join(', ')}. Keep only what is true.
            </Alert>
          )}
          {rewrite.changes.length > 0 && (
            <div className="mt-3 text-sm text-muted-foreground">
              <List items={rewrite.changes} />
            </div>
          )}
        </Part>
      )}
      {modelAnswer && (
        <Part title="What a strong answer covers">
          <p className="whitespace-pre-wrap">{modelAnswer}</p>
          <p className="mt-2 text-sm text-muted-foreground">
            A general example. Use your own experience, not this wording.
          </p>
        </Part>
      )}
    </>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 font-semibold">{title}</h3>
      {children}
    </section>
  );
}

const List = ({ items }: { items: string[] }) => (
  <ul className="list-disc space-y-1.5 pl-5 marker:text-muted-foreground">
    {items.map((item, index) => (
      <li key={index}>{item}</li>
    ))}
  </ul>
);
