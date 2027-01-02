'use client';

import { errorMessage, useCoachingSession, useDeleteCoaching } from '@sanvad/api-client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CoachingReview } from './coaching-review';
import { CoachingRoom } from './coaching-room';

export function CoachingScreen({ id }: { id: string }) {
  const { data: session, error } = useCoachingSession(id);
  return (
    <>
      <Link href="/coaching" className="text-sm font-semibold text-primary hover:underline">
        All coached practice
      </Link>
      <div className="mt-3">
        {error && !session && <Alert tone="error">{errorMessage(error)}</Alert>}
        {!session && !error && (
          <p aria-busy="true" className="text-muted-foreground">
            Loading…
          </p>
        )}
        {session?.status === 'active' && (
          <CoachingRoom key={session.questionNumber} session={session} />
        )}
        {session?.status === 'done' && (
          <div className="space-y-6">
            <CoachingReview session={session} />
            <DeletePractice id={id} />
          </div>
        )}
      </div>
    </>
  );
}

function DeletePractice({ id }: { id: string }) {
  const router = useRouter();
  const remove = useDeleteCoaching();
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
        Delete practice
      </Button>
    );
  }
  return (
    <Card className="max-w-2xl space-y-4">
      <p className="text-sm">
        Delete this practice and its feedback? A topic it cleared may come back to your weak spots.
      </p>
      {remove.error && <Alert tone="error">{errorMessage(remove.error)}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="destructive"
          disabled={remove.isPending}
          onClick={() => remove.mutate(id, { onSuccess: () => router.replace('/coaching') })}
        >
          Delete
        </Button>
        <Button size="sm" variant="outline" onClick={() => setConfirming(false)}>
          Keep it
        </Button>
      </div>
    </Card>
  );
}
