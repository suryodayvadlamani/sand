'use client';

import * as Sentry from '@sentry/nextjs';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <main
      id="main"
      className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-4 px-6"
    >
      <h1 className="text-3xl font-bold">This page stopped working</h1>
      <p className="text-muted-foreground">
        Your saved answers are safe. Trying again usually fixes it.
      </p>
      <Button onClick={reset}>Try again</Button>
    </main>
  );
}
