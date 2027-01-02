'use client';

import {
  errorMessage,
  useAnswerInterview,
  useDeleteInterview,
  useFinishInterview,
} from '@sanvad/api-client';
import { INTERVIEW_KIND_LABELS } from '@sanvad/api-client/labels';
import type { Interview, InterviewTurn } from '@sanvad/contracts';
import { INPUT_LIMITS } from '@sanvad/domain';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Label, Textarea } from '@/components/ui/field';

export function InterviewRoom({ interview }: { interview: Interview }) {
  const { id, role, kind, turns, questionNumber, questionCount, simulated } = interview;
  const send = useAnswerInterview(id);
  const [answer, setAnswer] = useState('');
  const lastTurn = useRef<HTMLLIElement>(null);

  useEffect(() => {
    lastTurn.current?.scrollIntoView({ block: 'nearest' });
  }, [turns.length]);

  const submit = (words: string | null): void => {
    const typed = answer;
    send.mutate(
      { answer: words, turns: turns.length },
      // Anything typed since then belongs to the next answer, so it stays.
      { onSuccess: () => setAnswer((current) => (current === typed ? '' : current)) },
    );
  };
  const canSend = answer.trim() !== '' && !send.isPending;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{role.title}</h1>
        <Badge>{INTERVIEW_KIND_LABELS[kind]}</Badge>
      </div>
      {simulated && (
        <Alert>
          This is a simulated interviewer for local testing. No AI model wrote these questions.
        </Alert>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          <ol aria-label="Conversation" aria-live="polite" className="space-y-4">
            {turns.map((turn, index) => (
              <Turn key={turn.id} turn={turn} ref={index === turns.length - 1 ? lastTurn : null} />
            ))}
          </ol>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (canSend) submit(answer);
            }}
          >
            <div className="flex items-baseline justify-between">
              <Label htmlFor="answer">Your answer</Label>
              <span className="text-sm text-muted-foreground tabular-nums">
                {answer.length} / {INPUT_LIMITS.answerMaxChars}
              </span>
            </div>
            <Textarea
              id="answer"
              rows={7}
              value={answer}
              readOnly={send.isPending}
              maxLength={INPUT_LIMITS.answerMaxChars}
              placeholder="Write it the way you would say it."
              onChange={(event) => setAnswer(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && canSend) {
                  event.preventDefault();
                  submit(answer);
                }
              }}
            />
            {send.error && (
              <Alert tone="error" className="mt-3">
                {errorMessage(send.error)}
              </Alert>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button type="submit" disabled={!canSend}>
                Send answer
              </Button>
              <Button variant="ghost" disabled={send.isPending} onClick={() => submit(null)}>
                Skip question
              </Button>
              {send.isPending && (
                <span role="status" className="text-sm text-muted-foreground">
                  The interviewer is thinking…
                </span>
              )}
            </div>
          </form>
        </div>
        <Card className="space-y-4 lg:sticky lg:top-6">
          <CardTitle>
            Question {questionNumber} of {questionCount}
          </CardTitle>
          <div aria-hidden className="flex gap-1.5">
            {Array.from({ length: questionCount }, (_, index) => (
              <span
                key={index}
                className={`h-2 flex-1 rounded-sm ${index < questionNumber ? 'bg-primary' : 'bg-secondary'}`}
              />
            ))}
          </div>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>Answer as you would in the real interview.</li>
            <li>There are no hints or retries.</li>
            <li>A skipped question gets the lowest score.</li>
            <li>Your report comes at the end.</li>
          </ul>
          <EndInterview
            id={id}
            busy={send.isPending}
            hasAnswer={turns.some(({ speaker, skipped }) => speaker === 'candidate' && !skipped)}
          />
        </Card>
      </div>
    </div>
  );
}

function Turn({ turn, ref }: { turn: InterviewTurn; ref: React.Ref<HTMLLIElement> }) {
  const mine = turn.speaker === 'candidate';
  return (
    <li
      ref={ref}
      className={`rounded-xl border p-4 ${mine ? 'ml-6 bg-muted sm:ml-12' : 'mr-6 bg-card sm:mr-12'}`}
    >
      <p className="text-sm font-semibold text-muted-foreground">{mine ? 'You' : 'Interviewer'}</p>
      <p className="mt-1 break-words whitespace-pre-wrap">{turn.text}</p>
    </li>
  );
}

/** With nothing answered there is nothing to report on, so ending then discards the interview. */
function EndInterview({ id, hasAnswer, busy }: { id: string; hasAnswer: boolean; busy: boolean }) {
  const router = useRouter();
  const finish = useFinishInterview(id);
  const remove = useDeleteInterview();
  const [confirming, setConfirming] = useState(false);
  const working = busy || finish.isPending || remove.isPending;
  const error = finish.error ?? remove.error;
  if (!confirming) {
    return (
      <Button variant="outline" size="sm" disabled={busy} onClick={() => setConfirming(true)}>
        End interview
      </Button>
    );
  }
  return (
    <div className="space-y-3 border-t pt-4 text-sm">
      <p>
        {hasAnswer
          ? 'End now and get a report on what you answered? Credits for the other questions come back.'
          : 'End now? You have not answered anything, so there is no report and all your credits come back.'}
      </p>
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={working}
          onClick={() => {
            if (hasAnswer) finish.mutate(undefined);
            else remove.mutate(id, { onSuccess: () => router.replace('/interviews') });
          }}
        >
          {hasAnswer ? 'End and get report' : 'End without a report'}
        </Button>
        <Button size="sm" variant="ghost" disabled={working} onClick={() => setConfirming(false)}>
          Keep going
        </Button>
      </div>
    </div>
  );
}
