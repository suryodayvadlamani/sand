'use client';

import {
  errorMessage,
  planProgress,
  useDeleteRole,
  useRole,
  useSetTaskDone,
} from '@sanvad/api-client';
import type { PlanTask, TargetRole } from '@sanvad/contracts';
import { STUDY_RESOURCES } from '@sanvad/domain';
import { Check, CircleDashed } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { MatchBar } from './match-bar';

const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' });

export function RoleDetail({ id }: { id: string }) {
  const { data: role, error } = useRole(id);
  return (
    <>
      <Link href="/roles" className="text-sm font-semibold text-primary hover:underline">
        All roles
      </Link>
      {error && !role && (
        <Alert tone="error" className="mt-6">
          {errorMessage(error)}
        </Alert>
      )}
      {!role && !error && (
        <p aria-busy="true" className="mt-6 text-muted-foreground">
          Loading…
        </p>
      )}
      {role && <Role role={role} />}
    </>
  );
}

function Role({ role }: { role: TargetRole }) {
  const facts = [
    role.company,
    role.interviewDate && `Interview on ${date.format(new Date(role.interviewDate))}`,
  ].filter(Boolean);
  return (
    <div className="mt-3 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{role.title}</h1>
          {facts.length > 0 && <p className="mt-1 text-muted-foreground">{facts.join(', ')}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href={`/interviews?role=${role.id}`}>Mock interview</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/practice">Practise a question</Link>
          </Button>
        </div>
      </div>
      {role.simulated && (
        <Alert>
          This is a simulated plan for local testing. No AI model read the job description.
        </Alert>
      )}
      {role.summary && <p className="max-w-prose">{role.summary}</p>}
      <div className="grid items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Plan role={role} />
        <div className="space-y-6">
          <SkillsCheck role={role} />
          <Rounds role={role} />
          <DeleteRole id={role.id} />
        </div>
      </div>
    </div>
  );
}

function Plan({ role }: { role: TargetRole }) {
  const setDone = useSetTaskDone(role.id);
  const { done, total } = planProgress(role);
  return (
    <Card className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CardTitle>Prep plan</CardTitle>
        <Badge>
          {done} of {total} done
        </Badge>
      </div>
      {setDone.error && <Alert tone="error">{errorMessage(setDone.error)}</Alert>}
      {role.plan.map(({ week, focus, tasks }) => (
        <section key={week} className="border-t pt-4">
          <h3 className="font-semibold">
            Week {week}: {focus}
          </h3>
          <ul className="mt-3 space-y-3">
            {tasks.map((task) => (
              <Task
                key={task.id}
                task={task}
                onChange={(checked) => setDone.mutate({ taskId: task.id, done: checked })}
              />
            ))}
          </ul>
        </section>
      ))}
    </Card>
  );
}

function Task({ task, onChange }: { task: PlanTask; onChange: (done: boolean) => void }) {
  const resource = STUDY_RESOURCES[task.topic];
  return (
    <li>
      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          className="mt-1 size-4 shrink-0 accent-primary"
          checked={task.done}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className={task.done ? 'text-muted-foreground line-through' : undefined}>
          {task.text}
        </span>
      </label>
      {resource && (
        <p className="mt-1 ml-7 text-sm text-muted-foreground">
          Read:{' '}
          <a
            href={resource.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary underline"
          >
            {resource.title}
          </a>
          , {resource.by}
        </p>
      )}
    </li>
  );
}

function SkillsCheck({ role }: { role: TargetRole }) {
  return (
    <Card className="space-y-4">
      <CardTitle>Skills check</CardTitle>
      <MatchBar percent={role.matchPercent} />
      <ul className="space-y-2 text-sm">
        {role.requiredSkills.map(({ name, shown }) => (
          <li key={name} className="flex items-start gap-2">
            {shown ? (
              <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
            ) : (
              <CircleDashed aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
            )}
            <span>
              {name}
              {!shown && <span className="text-muted-foreground">, not in your profile yet</span>}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">
        An estimate from your profile when you added this role. If you have a missing skill, add it
        in{' '}
        <Link href="/settings" className="text-primary underline">
          settings
        </Link>
        .
      </p>
      {role.niceToHave.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold">Nice to have</h3>
          <p className="mt-1 text-sm">{role.niceToHave.join(', ')}</p>
        </div>
      )}
    </Card>
  );
}

function Rounds({ role }: { role: TargetRole }) {
  if (role.rounds.length === 0) return null;
  return (
    <Card>
      <CardTitle>Likely rounds</CardTitle>
      <ol className="mt-4 space-y-3 text-sm">
        {role.rounds.map(({ name, tests }) => (
          <li key={name}>
            <span className="font-semibold">{name}</span>
            <span className="block text-muted-foreground">{tests}</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function DeleteRole({ id }: { id: string }) {
  const router = useRouter();
  const remove = useDeleteRole();
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
        Delete role
      </Button>
    );
  }
  return (
    <Card className="space-y-4">
      <p className="text-sm">Delete this role with its plan and interviews? It cannot be undone.</p>
      {remove.error && <Alert tone="error">{errorMessage(remove.error)}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="destructive"
          disabled={remove.isPending}
          onClick={() => remove.mutate(id, { onSuccess: () => router.replace('/roles') })}
        >
          Yes, delete
        </Button>
        <Button size="sm" variant="outline" onClick={() => setConfirming(false)}>
          Keep it
        </Button>
      </div>
    </Card>
  );
}
