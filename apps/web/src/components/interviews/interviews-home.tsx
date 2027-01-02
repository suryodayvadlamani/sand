'use client';

import {
  errorMessage,
  useCredits,
  useInterviews,
  useRoles,
  useStartInterview,
} from '@sanvad/api-client';
import { INTERVIEW_KIND_LABELS } from '@sanvad/api-client/labels';
import type { InterviewSummary, TargetRole } from '@sanvad/contracts';
import {
  canAfford,
  INTERVIEW_KINDS,
  INTERVIEW_LIMITS,
  MOCK_INTERVIEW_COST_CREDITS,
  type InterviewKind,
} from '@sanvad/domain';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label, Select } from '@/components/ui/field';

const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' });
const KIND_HELP: Record<InterviewKind, string> = {
  mixed: 'Stories from your work and questions on the job itself, in turn.',
  behavioural: 'Stories from your work: ownership, results and working with others.',
  technical: 'The knowledge and judgement this job needs.',
};

export function InterviewsHome({ roleId }: { roleId: string | undefined }) {
  const roles = useRoles();
  const interviews = useInterviews();
  const error = roles.error ?? interviews.error;
  const active = interviews.data?.find(({ status }) => status === 'active');
  const past = interviews.data?.filter(({ status }) => status !== 'active') ?? [];
  const loaded = roles.data && interviews.data;
  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Mock interviews</h1>
        <p className="mt-2 text-muted-foreground">
          Real conditions: no hints, no retries, and no feedback until the end. Then you get a full
          report.
        </p>
      </div>
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      {!loaded && !error && (
        <p aria-busy="true" className="text-muted-foreground">
          Loading…
        </p>
      )}
      {loaded && active && <InProgress interview={active} />}
      {loaded && !active && roles.data.length === 0 && (
        <Card className="space-y-4">
          <p>Questions are written for a job you are aiming for, so add one first.</p>
          <Button asChild>
            <Link href="/roles/new">Add a role</Link>
          </Button>
        </Card>
      )}
      {loaded && !active && roles.data.length > 0 && (
        <StartForm
          roles={roles.data}
          initialRoleId={roles.data.find(({ id }) => id === roleId)?.id ?? roles.data[0]?.id ?? ''}
        />
      )}
      {past.length > 0 && <PastInterviews interviews={past} />}
    </div>
  );
}

function InProgress({ interview }: { interview: InterviewSummary }) {
  return (
    <Card className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h2 className="font-semibold">You have an interview in progress</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {interview.role.title}, question {interview.questionNumber} of {interview.questionCount}
        </p>
      </div>
      <Button asChild>
        <Link href={`/interviews/${interview.id}`}>Continue</Link>
      </Button>
    </Card>
  );
}

function StartForm({ roles, initialRoleId }: { roles: TargetRole[]; initialRoleId: string }) {
  const router = useRouter();
  const start = useStartInterview();
  const credits = useCredits();
  const [roleId, setRoleId] = useState(initialRoleId);
  const [kind, setKind] = useState<InterviewKind>('mixed');
  const working = start.isPending || start.isSuccess;
  const short =
    credits.data !== undefined && !canAfford(credits.data.balance, MOCK_INTERVIEW_COST_CREDITS);
  return (
    <Card>
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          start.mutate(
            { roleId, kind },
            { onSuccess: ({ id }) => router.push(`/interviews/${id}`) },
          );
        }}
      >
        <div>
          <Label htmlFor="role">Role</Label>
          <Select id="role" value={roleId} onChange={(event) => setRoleId(event.target.value)}>
            {roles.map(({ id, title, company }) => (
              <option key={id} value={id}>
                {company ? `${title}, ${company}` : title}
              </option>
            ))}
          </Select>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">Questions</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            {INTERVIEW_KINDS.map((option) => (
              <label
                key={option}
                className="flex cursor-pointer items-start gap-3 rounded-md border p-3 has-checked:border-primary"
              >
                <input
                  type="radio"
                  name="kind"
                  value={option}
                  className="mt-1 size-4 shrink-0 accent-primary"
                  checked={kind === option}
                  onChange={() => setKind(option)}
                />
                <span>
                  <span className="font-semibold">{INTERVIEW_KIND_LABELS[option]}</span>
                  <span className="block text-sm text-muted-foreground">{KIND_HELP[option]}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <p className="text-sm text-muted-foreground">
          {INTERVIEW_LIMITS.questions} questions with possible follow-ups. Uses up to{' '}
          {MOCK_INTERVIEW_COST_CREDITS} credits, one for each question you answer.
        </p>
        {start.error && <Alert tone="error">{errorMessage(start.error)}</Alert>}
        {short && (
          <Alert>
            You need {MOCK_INTERVIEW_COST_CREDITS} credits to start and have {credits.data.balance}.{' '}
            <Link href="/usage" className="text-primary underline">
              See your credits
            </Link>
          </Alert>
        )}
        {working && (
          <p role="status" className="text-sm text-muted-foreground">
            Writing questions from your profile and the job. This can take up to a minute.
          </p>
        )}
        <Button type="submit" disabled={working || short}>
          Start interview
        </Button>
      </form>
    </Card>
  );
}

const STATUS_TEXT = { scoring: 'Writing your report', failed: 'Not scored yet' } as const;

function PastInterviews({ interviews }: { interviews: InterviewSummary[] }) {
  return (
    <section aria-labelledby="past">
      <h2 id="past" className="text-xl font-bold">
        Past interviews
      </h2>
      <ul className="mt-4 divide-y rounded-xl border bg-card">
        {interviews.map(({ id, role, kind, status, overall, startedAt }) => (
          <li key={id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <Link href={`/interviews/${id}`} className="font-semibold hover:underline">
                {role.title}
              </Link>
              <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                <Badge>{INTERVIEW_KIND_LABELS[kind]}</Badge>
                {date.format(new Date(startedAt))}
              </div>
            </div>
            {status === 'scoring' || status === 'failed' ? (
              <span className="text-sm text-muted-foreground">{STATUS_TEXT[status]}</span>
            ) : (
              <span className="font-semibold tabular-nums">
                {overall === null ? 'No score' : `${overall} / 100`}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
