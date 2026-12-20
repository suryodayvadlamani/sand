'use client';

import { errorMessage, useAttempt } from '@sanvad/api-client';
import Link from 'next/link';
import { FullFeedback } from '@/components/practice/feedback';
import { Alert } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';

export function AttemptDetail({ id }: { id: string }) {
  const { data: attempt, error } = useAttempt(id);
  return (
    <>
      <Link href="/history" className="text-sm font-semibold text-primary hover:underline">
        All answers
      </Link>
      {error && (
        <Alert tone="error" className="mt-6">
          {errorMessage(error)}
        </Alert>
      )}
      {!attempt && !error && (
        <p aria-busy="true" className="mt-6 text-muted-foreground">
          Loading…
        </p>
      )}
      {attempt && (
        <div className="mt-4 grid gap-8 lg:grid-cols-2">
          <section>
            <h1 className="text-2xl font-bold">{attempt.question.prompt}</h1>
            <p className="mt-6 leading-relaxed whitespace-pre-wrap">{attempt.answer}</p>
          </section>
          <Card>
            {attempt.evaluation ? (
              <FullFeedback evaluation={attempt.evaluation} />
            ) : (
              <p>This answer has no feedback.</p>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
