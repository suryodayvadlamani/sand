'use client';

import { errorMessage, useAttempts } from '@sanvad/api-client';
import { BANDS, COMPETENCY_LABELS } from '@sanvad/api-client/labels';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

const dateTime = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

export function HistoryList() {
  const query = useAttempts();
  if (query.error)
    return (
      <Alert tone="error" className="mt-6">
        {errorMessage(query.error)}
      </Alert>
    );
  if (!query.data)
    return (
      <p aria-busy="true" className="mt-6 text-muted-foreground">
        Loading…
      </p>
    );
  const attempts = query.data.pages.flatMap((page) => page.items);
  if (attempts.length === 0) {
    return (
      <div className="mt-6 space-y-4">
        <p className="text-muted-foreground">Answers you get feedback on are kept here.</p>
        <Button asChild>
          <Link href="/practice">Answer your first question</Link>
        </Button>
      </div>
    );
  }
  return (
    <>
      <ul className="mt-6 divide-y rounded-xl border bg-card">
        {attempts.map(({ id, question, evaluation, createdAt }) => (
          <li key={id}>
            <Link
              href={`/history/${id}`}
              className="flex items-center justify-between gap-4 p-4 hover:bg-muted"
            >
              <span className="min-w-0">
                <span className="block font-semibold">{question.prompt}</span>
                <span className="mt-1 block text-sm text-muted-foreground">
                  {COMPETENCY_LABELS[question.competency]}, {dateTime.format(new Date(createdAt))}
                </span>
              </span>
              {evaluation && (
                <span className="flex shrink-0 items-center gap-3">
                  <Badge variant={BANDS[evaluation.band].tone} className="hidden sm:inline-flex">
                    {BANDS[evaluation.band].label}
                  </Badge>
                  <span className="text-xl font-bold tabular-nums">{evaluation.overall}</span>
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
      {query.hasNextPage && (
        <Button
          variant="outline"
          className="mt-4"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          Show more
        </Button>
      )}
    </>
  );
}
