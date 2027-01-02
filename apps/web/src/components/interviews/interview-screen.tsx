'use client';

import {
  errorMessage,
  useDeleteInterview,
  useFinishInterview,
  useInterview,
} from '@sanvad/api-client';
import type { Interview } from '@sanvad/contracts';
import { MOCK_INTERVIEW_COST_CREDITS } from '@sanvad/domain';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { InterviewReportView } from './interview-report';
import { InterviewRoom } from './interview-room';

export function InterviewScreen({ id }: { id: string }) {
  const { data: interview, error } = useInterview(id);
  return (
    <>
      <Link href="/interviews" className="text-sm font-semibold text-primary hover:underline">
        All interviews
      </Link>
      <div className="mt-3">
        {error && !interview && <Alert tone="error">{errorMessage(error)}</Alert>}
        {!interview && !error && (
          <p aria-busy="true" className="text-muted-foreground">
            Loading…
          </p>
        )}
        {interview && <Stage interview={interview} />}
      </div>
    </>
  );
}

function Stage({ interview }: { interview: Interview }) {
  if (interview.status === 'active') return <InterviewRoom interview={interview} />;
  if (interview.status === 'scoring') {
    return (
      <Card role="status" className="max-w-2xl space-y-2">
        <h1 className="text-2xl font-bold">Writing your report</h1>
        <p className="text-muted-foreground">
          Every answer is being assessed. This usually takes about a minute, and you can leave this
          page and come back.
        </p>
      </Card>
    );
  }
  return (
    <div className="space-y-6">
      {interview.status === 'failed' ? (
        <ScoringFailed id={interview.id} />
      ) : (
        <InterviewReportView interview={interview} />
      )}
      <DeleteInterview id={interview.id} />
    </div>
  );
}

function ScoringFailed({ id }: { id: string }) {
  const finish = useFinishInterview(id);
  return (
    <Card className="max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">We could not finish your report</h1>
      <p>
        Your answers are saved and your credits are back. Trying again holds{' '}
        {MOCK_INTERVIEW_COST_CREDITS} credits.
      </p>
      {finish.error && <Alert tone="error">{errorMessage(finish.error)}</Alert>}
      <Button disabled={finish.isPending} onClick={() => finish.mutate(undefined)}>
        Try again
      </Button>
    </Card>
  );
}

function DeleteInterview({ id }: { id: string }) {
  const router = useRouter();
  const remove = useDeleteInterview();
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
        Delete interview
      </Button>
    );
  }
  return (
    <Card className="max-w-2xl space-y-4">
      <p className="text-sm">Delete this interview and its report? It cannot be undone.</p>
      {remove.error && <Alert tone="error">{errorMessage(remove.error)}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="destructive"
          disabled={remove.isPending}
          onClick={() => remove.mutate(id, { onSuccess: () => router.replace('/interviews') })}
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
