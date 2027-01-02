'use client';

import {
  errorMessage,
  useCoachingSessions,
  useCredits,
  useProgress,
  useRoles,
  useStartCoaching,
} from '@sanvad/api-client';
import { INTERVIEW_KIND_LABELS, STUDY_TOPIC_LABELS } from '@sanvad/api-client/labels';
import type { CoachingSummary, TargetRole } from '@sanvad/contracts';
import {
  canAfford,
  canRetest,
  COACHED_ANSWER_COST_CREDITS,
  COACHING_LIMITS,
  STUDY_TOPICS,
  type InterviewKind,
  type StudyTopic,
} from '@sanvad/domain';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { KindPicker, RoleSelect } from '@/components/interviews/start-fields';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label, Select } from '@/components/ui/field';

const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' });
const RETESTABLE = STUDY_TOPICS.filter(canRetest);

export function CoachingHome({
  roleId,
  topic,
}: {
  roleId: string | undefined;
  topic: string | undefined;
}) {
  const roles = useRoles();
  const sessions = useCoachingSessions();
  const error = roles.error ?? sessions.error;
  const active = sessions.data?.find(({ status }) => status === 'active');
  const past = sessions.data?.filter(({ status }) => status !== 'active') ?? [];
  const loaded = roles.data && sessions.data;
  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Coached practice</h1>
        <p className="mt-2 text-muted-foreground">
          Questions for one role, with feedback after every answer. Ask for a hint, and try again as
          often as you like. It does not change your readiness score.
        </p>
      </div>
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      {!loaded && !error && (
        <p aria-busy="true" className="text-muted-foreground">
          Loading…
        </p>
      )}
      {loaded && active && <InProgress session={active} />}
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
          initialTopic={RETESTABLE.find((one) => one === topic) ?? null}
        />
      )}
      {past.length > 0 && <PastPractice sessions={past} />}
    </div>
  );
}

function InProgress({ session }: { session: CoachingSummary }) {
  return (
    <Card className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h2 className="font-semibold">You have practice in progress</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {session.role.title}, question {session.questionNumber} of {session.questionCount}
        </p>
      </div>
      <Button asChild>
        <Link href={`/coaching/${session.id}`}>Continue</Link>
      </Button>
    </Card>
  );
}

function StartForm({
  roles,
  initialRoleId,
  initialTopic,
}: {
  roles: TargetRole[];
  initialRoleId: string;
  initialTopic: StudyTopic | null;
}) {
  const router = useRouter();
  const start = useStartCoaching();
  const credits = useCredits();
  const progress = useProgress();
  const [roleId, setRoleId] = useState(initialRoleId);
  const [kind, setKind] = useState<InterviewKind>('mixed');
  const [topic, setTopic] = useState(initialTopic);
  const weak =
    progress.data?.roles
      .find((role) => role.roleId === roleId)
      ?.weakTopics.map((one) => one.topic)
      .filter(canRetest) ?? [];
  const working = start.isPending || start.isSuccess;
  const short =
    credits.data !== undefined && !canAfford(credits.data.balance, COACHED_ANSWER_COST_CREDITS);
  const option = (one: StudyTopic) => (
    <option key={one} value={one}>
      {STUDY_TOPIC_LABELS[one]}
    </option>
  );
  return (
    <Card>
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          start.mutate(
            { roleId, kind, topic },
            { onSuccess: ({ id }) => router.push(`/coaching/${id}`) },
          );
        }}
      >
        <RoleSelect roles={roles} value={roleId} onChange={setRoleId} />
        <div>
          <Label htmlFor="topic">Retest one topic (optional)</Label>
          <Select
            id="topic"
            value={topic ?? ''}
            onChange={(event) =>
              setTopic(RETESTABLE.find((one) => one === event.target.value) ?? null)
            }
          >
            <option value="">No, practise a range of questions</option>
            {weak.length > 0 && <optgroup label="Your weak spots">{weak.map(option)}</optgroup>}
            <optgroup label="Other topics">
              {RETESTABLE.filter((one) => !weak.includes(one)).map(option)}
            </optgroup>
          </Select>
        </div>
        {topic === null && <KindPicker value={kind} onChange={setKind} />}
        <p className="text-sm text-muted-foreground">
          {topic === null
            ? `${COACHING_LIMITS.questions} questions, with hints.`
            : `${COACHING_LIMITS.retestQuestions} questions on this topic, without hints. Solid first tries at all of them clear it from your weak spots.`}{' '}
          Each answer you send for feedback uses one credit, and so does each retry.
        </p>
        {start.error && <Alert tone="error">{errorMessage(start.error)}</Alert>}
        {short && (
          <Alert>
            You have no credits left.{' '}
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
          {topic === null ? 'Start practice' : 'Start retest'}
        </Button>
      </form>
    </Card>
  );
}

function PastPractice({ sessions }: { sessions: CoachingSummary[] }) {
  return (
    <section aria-labelledby="past">
      <h2 id="past" className="text-xl font-bold">
        Past practice
      </h2>
      <ul className="mt-4 divide-y rounded-xl border bg-card">
        {sessions.map(({ id, role, kind, topic, passed, latestScore, startedAt }) => (
          <li key={id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <Link href={`/coaching/${id}`} className="font-semibold hover:underline">
                {topic ? `Retest: ${STUDY_TOPIC_LABELS[topic]}` : role.title}
              </Link>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                {topic ? (
                  <>
                    {passed && <Badge variant="success">Passed</Badge>}
                    {role.title}
                  </>
                ) : (
                  <Badge>{INTERVIEW_KIND_LABELS[kind]}</Badge>
                )}
                {date.format(new Date(startedAt))}
              </div>
            </div>
            <span className="font-semibold tabular-nums">
              {latestScore === null ? 'No score' : `${latestScore} / 100`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
