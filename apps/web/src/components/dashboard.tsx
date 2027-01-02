'use client';

import { errorMessage, useDashboard, useSetTaskDone } from '@sanvad/api-client';
import { BANDS, INTERVIEW_KIND_LABELS } from '@sanvad/api-client/labels';
import type { InterviewSummary, TargetRole } from '@sanvad/contracts';
import { scoreBand, type NextStep } from '@sanvad/domain';
import Link from 'next/link';
import { MatchBar } from '@/components/roles/match-bar';
import { RetestLink } from '@/components/retest-link';
import { StudyLink } from '@/components/study-link';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';

type Data = NonNullable<ReturnType<typeof useDashboard>['data']>;
type Focus = NonNullable<Data['focus']>;

const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' });
const RECENT_SHOWN = 5;
const WEAK_TOPICS_SHOWN = 3;

export function Dashboard() {
  const { data, error } = useDashboard();
  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold">Dashboard</h1>
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      {!data && !error && (
        <p aria-busy="true" className="text-muted-foreground">
          Loading…
        </p>
      )}
      {data && (
        <>
          {data.simulated && (
            <Alert>
              These scores include simulated reports from local testing, so ignore the numbers.
            </Alert>
          )}
          <Next step={data.nextStep} data={data} />
          <div className="grid items-start gap-8 lg:grid-cols-[1.6fr_1fr]">
            <div className="min-w-0 space-y-8">
              <Roles roles={data.roles} />
              <Recent interviews={data.interviews} />
            </div>
            {data.focus && (
              <div className="min-w-0 space-y-6">
                <WeakTopics focus={data.focus} />
                <Tasks focus={data.focus} />
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function wording(step: NextStep, { roles, interviews, coaching }: Data) {
  const roleTitle = (id: string) => roles.find(({ role }) => role.id === id)?.role.title ?? '';
  const interviewRole = (id: string) => interviews.find((one) => one.id === id)?.role.title ?? '';
  switch (step.kind) {
    case 'continue_interview':
      return {
        title: 'Pick up your interview',
        detail: `${interviewRole(step.interviewId)}. Your conversation so far is saved.`,
        action: 'Continue',
        href: `/interviews/${step.interviewId}`,
      };
    case 'continue_coaching':
      return {
        title: 'Pick up your practice',
        detail: `${coaching.find(({ id }) => id === step.sessionId)?.role.title ?? ''}. Your answers so far are saved.`,
        action: 'Continue',
        href: `/coaching/${step.sessionId}`,
      };
    case 'await_report':
      return {
        title: 'Your report is being written',
        detail: `${interviewRole(step.interviewId)}. This usually takes a minute or two.`,
        action: 'Open report',
        href: `/interviews/${step.interviewId}`,
      };
    case 'retry_scoring':
      return {
        title: 'Your last interview was not scored',
        detail: `${interviewRole(step.interviewId)}. Your answers are saved, so you can try scoring it again.`,
        action: 'Open interview',
        href: `/interviews/${step.interviewId}`,
      };
    case 'add_role':
      return {
        title: 'Add the role you are aiming for',
        detail: 'You get a skills check against your profile and a weekly prep plan.',
        action: 'Add a role',
        href: '/roles/new',
      };
    case 'take_baseline':
      return {
        title: `Take your baseline for ${roleTitle(step.roleId)}`,
        detail: 'A complete mock interview. Every later score is compared with it.',
        action: 'Start baseline',
        href: `/interviews?role=${step.roleId}`,
      };
    case 'retest_topic':
      return {
        title: `Study this, then retest it: ${step.weakTopic.label}`,
        detail: `It came up as a gap in ${step.weakTopic.answers} recent ${step.weakTopic.answers === 1 ? 'answer' : 'answers'}.`,
        action: 'Retest it',
        href: `/coaching?role=${step.roleId}&topic=${step.weakTopic.topic}`,
      };
    case 'take_interview':
      return {
        title: 'Keep going',
        detail: `Take another mock interview for ${roleTitle(step.roleId)} and watch your trend.`,
        action: 'Start an interview',
        href: `/interviews?role=${step.roleId}`,
      };
  }
}

function Next({ step, data }: { step: NextStep; data: Data }) {
  const { title, detail, action, href } = wording(step, data);
  return (
    <Card className="flex flex-wrap items-center justify-between gap-4 border-primary">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-primary">Next step</p>
        <h2 className="mt-1 text-xl font-bold">{title}</h2>
        <p className="mt-1 text-muted-foreground">{detail}</p>
      </div>
      <Button asChild>
        <Link href={href}>{action}</Link>
      </Button>
    </Card>
  );
}

function Roles({ roles }: { roles: Data['roles'] }) {
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold">Your roles</h2>
        {roles.length > 0 && (
          <Button asChild size="sm" variant="outline">
            <Link href="/roles/new">Add a role</Link>
          </Button>
        )}
      </div>
      {roles.length === 0 && (
        <p className="text-muted-foreground">The jobs you are aiming for appear here.</p>
      )}
      {roles.map(({ role, readiness }) => (
        <RoleCard key={role.id} role={role} readiness={readiness} />
      ))}
    </section>
  );
}

function RoleCard({ role, readiness }: { role: TargetRole; readiness: number | null }) {
  const { id, title, company, matchPercent } = role;
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">{title}</h3>
          {company && <p className="text-sm text-muted-foreground">{company}</p>}
        </div>
        {readiness === null ? (
          <Badge>No baseline yet</Badge>
        ) : (
          <div className="text-right">
            <p className="text-sm text-muted-foreground">Readiness</p>
            <p className="flex items-center gap-2">
              <span className="text-2xl font-extrabold">{readiness}</span>
              <Badge variant={BANDS[scoreBand(readiness)].tone}>
                {BANDS[scoreBand(readiness)].label}
              </Badge>
            </p>
          </div>
        )}
      </div>
      <MatchBar percent={matchPercent} />
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm">
          <Link href={`/interviews?role=${id}`} aria-label={`Mock interview for ${title}`}>
            Mock interview
          </Link>
        </Button>
        <Button asChild size="sm" variant="outline">
          <Link href={`/coaching?role=${id}`} aria-label={`Coached practice for ${title}`}>
            Practise
          </Link>
        </Button>
        <Button asChild size="sm" variant="outline">
          <Link href={`/roles/${id}`} aria-label={`Plan and details for ${title}`}>
            Plan and details
          </Link>
        </Button>
        {readiness !== null && (
          <Button asChild size="sm" variant="ghost">
            <Link href={`/progress?role=${id}`} aria-label={`Progress for ${title}`}>
              Progress
            </Link>
          </Button>
        )}
      </div>
    </Card>
  );
}

const STATUS_TEXT = {
  active: 'In progress',
  scoring: 'Writing your report',
  failed: 'Not scored yet',
} as const;

function Recent({ interviews }: { interviews: InterviewSummary[] }) {
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-bold">Recent interviews</h2>
      {interviews.length === 0 ? (
        <p className="text-muted-foreground">Your interviews appear here with their reports.</p>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {interviews
            .slice(0, RECENT_SHOWN)
            .map(({ id, role, kind, status, overall, startedAt }) => (
              <li key={id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <Link href={`/interviews/${id}`} className="font-semibold hover:underline">
                    {role.title}
                  </Link>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {INTERVIEW_KIND_LABELS[kind]}, {date.format(new Date(startedAt))}
                  </p>
                </div>
                {status === 'done' ? (
                  <span className="font-semibold tabular-nums">
                    {overall === null ? 'No score' : `${overall} / 100`}
                  </span>
                ) : (
                  <span className="text-sm text-muted-foreground">{STATUS_TEXT[status]}</span>
                )}
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}

function WeakTopics({ focus }: { focus: Focus }) {
  return (
    <Card className="space-y-4">
      <CardTitle>Weak spots to study</CardTitle>
      {focus.weakTopics.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Gaps from your latest interviews appear here, with something to read.
        </p>
      ) : (
        <ul className="divide-y">
          {focus.weakTopics.slice(0, WEAK_TOPICS_SHOWN).map(({ topic, label, explanation }) => (
            <li key={topic} className="space-y-1 py-4 first:pt-0 last:pb-0">
              <h3 className="font-semibold">{label}</h3>
              <p className="text-sm">{explanation}</p>
              <StudyLink topic={topic} />
              <RetestLink roleId={focus.role.id} topic={topic} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Tasks({ focus: { role, tasks } }: { focus: Focus }) {
  const setDone = useSetTaskDone(role.id);
  return (
    <Card className="space-y-4">
      <div>
        <CardTitle>Up next in your plan</CardTitle>
        <p className="mt-1 text-sm text-muted-foreground">{role.title}</p>
      </div>
      {setDone.error && <Alert tone="error">{errorMessage(setDone.error)}</Alert>}
      {tasks.length === 0 && (
        <p className="text-sm">Every task is done. Well done for finishing the plan.</p>
      )}
      <ul className="space-y-3">
        {tasks.map(({ id, text, week }) => (
          <li key={id}>
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                className="mt-1 size-4 shrink-0 accent-primary"
                checked={false}
                onChange={() => setDone.mutate({ taskId: id, done: true })}
              />
              <span>
                {text}
                <span className="block text-sm text-muted-foreground">Week {week}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <Link href={`/roles/${role.id}`} className="text-sm font-semibold text-primary underline">
        See the whole plan
      </Link>
    </Card>
  );
}
