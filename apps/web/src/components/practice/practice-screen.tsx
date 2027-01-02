'use client';

import { errorMessage, usePractice } from '@sanvad/api-client';
import { COMPETENCY_LABELS, DIFFICULTY_LABELS } from '@sanvad/api-client/labels';
import { INPUT_LIMITS } from '@sanvad/domain';
import { Lightbulb } from 'lucide-react';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label, Textarea } from '@/components/ui/field';
import { FeedbackText, FullFeedback } from './feedback';

export function PracticeScreen() {
  const practice = usePractice();
  const { phase, question, answer, hint } = practice;

  if (phase.name === 'load_failed') {
    return (
      <div className="max-w-md space-y-4">
        <Alert tone="error">{errorMessage(phase.error)}</Alert>
        <Button onClick={() => void practice.loadNext()}>Try again</Button>
      </div>
    );
  }
  if (phase.name === 'loading' || !question) {
    return (
      <p aria-busy="true" className="text-muted-foreground">
        Finding a question…
      </p>
    );
  }

  const answering = phase.name === 'answering';
  const reviewed = phase.name === 'reviewed';
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section aria-labelledby="question">
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{COMPETENCY_LABELS[question.competency]}</Badge>
          <Badge>{DIFFICULTY_LABELS[question.difficulty]}</Badge>
          <Link href="/coaching" className="ml-auto text-sm font-semibold text-primary underline">
            Practise for a role
          </Link>
          <Link href="/history" className="text-sm font-semibold text-primary underline">
            Past answers
          </Link>
        </div>
        <h1 id="question" className="mt-3 text-2xl font-bold">
          {question.prompt}
        </h1>
        {hint && <Alert className="mt-4">{hint}</Alert>}
        <form
          className="mt-6"
          onSubmit={(event) => {
            event.preventDefault();
            void practice.submit();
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
            rows={12}
            value={answer}
            readOnly={!answering}
            maxLength={INPUT_LIMITS.answerMaxChars}
            placeholder="Write it the way you would say it."
            onChange={(event) => practice.setAnswer(event.target.value)}
          />
          {answering && phase.error !== undefined && (
            <Alert tone="error" className="mt-3">
              {errorMessage(phase.error)}
            </Alert>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {reviewed ? (
              <>
                <Button onClick={practice.retry}>Try this question again</Button>
                <Button variant="outline" onClick={() => void practice.loadNext()}>
                  Next question
                </Button>
              </>
            ) : (
              <>
                <Button type="submit" disabled={!answering || !practice.canSubmit}>
                  Get feedback
                </Button>
                <Button
                  variant="outline"
                  disabled={!answering || hint !== null}
                  onClick={() => void practice.showHint()}
                >
                  <Lightbulb aria-hidden /> Hint
                </Button>
                <Button variant="ghost" disabled={!answering} onClick={() => void practice.skip()}>
                  Skip
                </Button>
              </>
            )}
          </div>
        </form>
      </section>
      <section aria-label="Feedback" aria-live="polite" aria-busy={phase.name === 'evaluating'}>
        <Card className="min-h-64">
          {answering && (
            <p className="text-muted-foreground">
              Feedback appears here. Each evaluated answer uses one credit.
            </p>
          )}
          {phase.name === 'waiting_for_network' && (
            <p>
              You are offline. Your answer is saved and will be sent when the connection returns.
            </p>
          )}
          {phase.name === 'evaluating' && (
            <div className="space-y-6">
              <p className="text-sm font-semibold text-accent-text">Reading your answer…</p>
              <FeedbackText feedback={phase.feedback} />
            </div>
          )}
          {reviewed && phase.attempt.evaluation && (
            <FullFeedback evaluation={phase.attempt.evaluation} />
          )}
        </Card>
      </section>
    </div>
  );
}
