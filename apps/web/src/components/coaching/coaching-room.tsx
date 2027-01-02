'use client';

import {
  errorMessage,
  useAnswerCoaching,
  useCoachingHint,
  useDeleteCoaching,
  useFinishCoaching,
  useNextCoachingQuestion,
} from '@sanvad/api-client';
import { INTERVIEW_KIND_LABELS, STUDY_TOPIC_LABELS } from '@sanvad/api-client/labels';
import type { CoachingSession } from '@sanvad/contracts';
import { INPUT_LIMITS } from '@sanvad/domain';
import { Lightbulb } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label, Textarea } from '@/components/ui/field';
import { AnswerFeedback } from './answer-feedback';

/** One question at a time. Mounted afresh for each, so nothing typed carries over. */
export function CoachingRoom({ session }: { session: CoachingSession }) {
  const { id, role, topic, questionNumber, questionCount, questions, simulated } = session;
  const question = questions.find(({ number }) => number === questionNumber);
  const send = useAnswerCoaching(id);
  const hint = useCoachingHint(id);
  const next = useNextCoachingQuestion(id);
  const [draft, setDraft] = useState('');
  const [retrying, setRetrying] = useState(false);
  if (!question) return null;

  const { answers } = question;
  const latest = answers.at(-1);
  const reviewing = latest !== undefined && !retrying;
  const last = questionNumber === questionCount;
  const error = send.error ?? hint.error ?? next.error;
  const busy = send.isPending || next.isPending;
  const canSend = draft.trim().length >= INPUT_LIMITS.answerMinChars && !busy;
  const submit = (): void =>
    send.mutate(
      { questionNumber, tries: answers.length, answer: draft },
      { onSuccess: () => setRetrying(false) },
    );
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold">{role.title}</span>
        {topic && <Badge variant="accent">Retest: {STUDY_TOPIC_LABELS[topic]}</Badge>}
        <Badge>{INTERVIEW_KIND_LABELS[question.kind]}</Badge>
        <span className="text-muted-foreground">
          Question {questionNumber} of {questionCount}
        </span>
      </div>
      {simulated && (
        <Alert>This is a simulated coach for local testing. No AI model reads your answers.</Alert>
      )}
      <div className="grid items-start gap-8 lg:grid-cols-2">
        <section aria-labelledby="question" className="min-w-0">
          <h1 id="question" className="text-2xl font-bold break-words">
            {question.text}
          </h1>
          {question.hint && <Alert className="mt-4">{question.hint}</Alert>}
          <form
            className="mt-6"
            onSubmit={(event) => {
              event.preventDefault();
              if (canSend) submit();
            }}
          >
            <div className="flex items-baseline justify-between">
              <Label htmlFor="answer">
                {answers.length > (reviewing ? 1 : 0)
                  ? `Your answer, try ${answers.length + (reviewing ? 0 : 1)}`
                  : 'Your answer'}
              </Label>
              <span className="text-sm text-muted-foreground tabular-nums">
                {(reviewing ? latest.text : draft).length} / {INPUT_LIMITS.answerMaxChars}
              </span>
            </div>
            <Textarea
              id="answer"
              rows={10}
              value={reviewing ? latest.text : draft}
              readOnly={reviewing || busy}
              maxLength={INPUT_LIMITS.answerMaxChars}
              placeholder="Write it the way you would say it."
              onChange={(event) => setDraft(event.target.value)}
            />
            {error && (
              <Alert tone="error" className="mt-3">
                {errorMessage(error)}
              </Alert>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              {reviewing ? (
                <>
                  <Button disabled={busy} onClick={() => next.mutate(questionNumber)}>
                    {last ? 'Finish' : 'Next question'}
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      setDraft('');
                      setRetrying(true);
                    }}
                  >
                    Try this question again
                  </Button>
                </>
              ) : (
                <>
                  <Button type="submit" disabled={!canSend}>
                    Get feedback
                  </Button>
                  {topic === null && (
                    <Button
                      variant="outline"
                      disabled={busy || hint.isPending || question.hint !== null}
                      onClick={() => hint.mutate(questionNumber)}
                    >
                      <Lightbulb aria-hidden /> Hint
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={() => (latest ? setRetrying(false) : next.mutate(questionNumber))}
                  >
                    {latest ? 'Cancel retry' : 'Skip question'}
                  </Button>
                </>
              )}
            </div>
          </form>
        </section>
        <section aria-label="Feedback" aria-live="polite" aria-busy={send.isPending}>
          <Card className="min-h-48">
            {send.isPending ? (
              <p className="font-semibold text-accent-text">
                Reading your answer. This can take up to a minute.
              </p>
            ) : latest ? (
              <AnswerFeedback
                evaluation={latest.evaluation}
                before={answers.at(-2)?.evaluation.overall ?? null}
              />
            ) : (
              <p className="text-muted-foreground">
                Feedback appears here. Each answer you send uses one credit.
                {topic && ' In a retest, your first try at each question is the one that counts.'}
              </p>
            )}
          </Card>
        </section>
      </div>
      <EndPractice
        id={id}
        busy={busy}
        hasAnswer={questions.some((one) => one.answers.length > 0)}
      />
    </div>
  );
}

/** With nothing answered there is nothing to look back on, so ending then discards it. */
function EndPractice({ id, hasAnswer, busy }: { id: string; hasAnswer: boolean; busy: boolean }) {
  const router = useRouter();
  const finish = useFinishCoaching(id);
  const remove = useDeleteCoaching();
  const error = finish.error ?? remove.error;
  return (
    <div className="space-y-3 border-t pt-4">
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      <Button
        variant="ghost"
        size="sm"
        disabled={busy || finish.isPending || remove.isPending}
        onClick={() => {
          if (hasAnswer) finish.mutate(undefined);
          else remove.mutate(id, { onSuccess: () => router.replace('/coaching') });
        }}
      >
        End practice
      </Button>
    </div>
  );
}
