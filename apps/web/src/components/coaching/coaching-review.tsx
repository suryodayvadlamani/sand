import { BANDS, INTERVIEW_KIND_LABELS, STUDY_TOPIC_LABELS } from '@sanvad/api-client/labels';
import type { CoachingQuestion, CoachingSession } from '@sanvad/contracts';
import { scoreBand } from '@sanvad/domain';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { AnswerFeedback } from './answer-feedback';

const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' });

/** A finished session: how it went, and every try with its feedback. */
export function CoachingReview({ session }: { session: CoachingSession }) {
  const { role, topic, kind, passed, startedAt, questions, simulated } = session;
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">
            {topic ? `Retest: ${STUDY_TOPIC_LABELS[topic]}` : `${role.title}: coached practice`}
          </h1>
          <p className="mt-1 text-muted-foreground">
            {topic ? role.title : INTERVIEW_KIND_LABELS[kind]}, {date.format(new Date(startedAt))}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href={`/coaching?role=${role.id}${topic && !passed ? `&topic=${topic}` : ''}`}>
              {topic && !passed ? 'Retest again' : 'Practise more'}
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/interviews?role=${role.id}`}>Mock interview</Link>
          </Button>
        </div>
      </div>
      {simulated && (
        <Alert>
          This is simulated feedback for local testing. No AI model read the answers, so ignore the
          scores.
        </Alert>
      )}
      <Result session={session} />
      <section className="space-y-4">
        <h2 className="text-xl font-bold">Question by question</h2>
        {questions.map((question) => (
          <Question key={question.number} question={question} />
        ))}
      </section>
    </div>
  );
}

function Result({ session }: { session: CoachingSession }) {
  const { topic, passed, firstScore, latestScore } = session;
  return (
    <Card className="space-y-3">
      {latestScore === null ? (
        <p className="font-semibold">No score this time</p>
      ) : (
        <div className="flex items-center gap-3">
          <p className="text-3xl font-extrabold tabular-nums">
            {latestScore}
            <span className="text-base font-medium text-muted-foreground"> / 100</span>
          </p>
          <Badge variant={BANDS[scoreBand(latestScore)].tone}>
            {BANDS[scoreBand(latestScore)].label}
          </Badge>
        </div>
      )}
      {firstScore !== null && firstScore !== latestScore && (
        <p className="text-sm text-muted-foreground">
          Your first tries averaged {firstScore}. This is the average of your latest ones.
        </p>
      )}
      {topic && (
        <p>
          {passed
            ? 'You passed. This topic is off your weak spots unless a later interview shows it again.'
            : 'Not passed yet. To clear the topic, answer every question with first tries that average solid or better.'}
        </p>
      )}
    </Card>
  );
}

function Question({ question: { number, text, hint, answers } }: { question: CoachingQuestion }) {
  return (
    <details open={number === 1} className="rounded-xl border bg-card p-6">
      <summary className="cursor-pointer">
        <span className="font-semibold">
          {number}. {text}
        </span>
        <span className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          {answers.length === 0 ? (
            <Badge>Not answered</Badge>
          ) : (
            <span className="font-semibold tabular-nums">
              {answers.map(({ evaluation }) => evaluation.overall).join(', then ')}
            </span>
          )}
          {hint && <Badge>Hint used</Badge>}
        </span>
      </summary>
      {answers.map(({ id, text: answer, evaluation }, index) => (
        <div key={id} className="mt-5 space-y-6 border-t pt-5">
          <div>
            <h3 className="mb-2 font-semibold">
              {answers.length > 1 ? `Your answer, try ${index + 1}` : 'Your answer'}
            </h3>
            <p className="break-words whitespace-pre-wrap">{answer}</p>
          </div>
          <AnswerFeedback
            evaluation={evaluation}
            before={answers[index - 1]?.evaluation.overall ?? null}
          />
        </div>
      ))}
    </details>
  );
}
