'use client';

import { errorMessage, useProgress } from '@sanvad/api-client';
import { BANDS, STUDY_TOPIC_LABELS } from '@sanvad/api-client/labels';
import type { CountedInterview, RoleProgress } from '@sanvad/contracts';
import { RECENT_INTERVIEWS, scoreBand } from '@sanvad/domain';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { ScoreBar, ScoreGroups } from '@/components/score-bar';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Label, Select } from '@/components/ui/field';
import { TrendChart } from './trend-chart';

const signed = new Intl.NumberFormat('en-IN', { signDisplay: 'exceptZero' });

export function ProgressScreen({ roleId }: { roleId: string | undefined }) {
  const { data, error } = useProgress();
  const [chosen, setChosen] = useState(roleId);
  const role = data?.roles.find((one) => one.roleId === chosen) ?? data?.roles[0];
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-bold">Progress</h1>
        {data && role && data.roles.length > 1 && (
          <div className="w-full sm:w-72">
            <Label htmlFor="role">Role</Label>
            <Select
              id="role"
              value={role.roleId}
              onChange={(event) => setChosen(event.target.value)}
            >
              {data.roles.map(({ roleId: id, title }) => (
                <option key={id} value={id}>
                  {title}
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      {!data && !error && (
        <p aria-busy="true" className="text-muted-foreground">
          Loading…
        </p>
      )}
      {data && !role && (
        <Card className="space-y-4">
          <p>Add a role and take a mock interview to see your progress.</p>
          <Button asChild>
            <Link href="/roles/new">Add a role</Link>
          </Button>
        </Card>
      )}
      {role && <ForRole key={role.roleId} role={role} />}
    </div>
  );
}

function ForRole({ role }: { role: RoleProgress }) {
  const { interviews, notCounted, topics } = role;
  const first = interviews[0];
  const last = interviews.at(-1);
  return (
    <>
      {role.simulated && (
        <Alert>
          These scores include simulated reports from local testing, so ignore the numbers.
        </Alert>
      )}
      {first && last ? (
        <>
          <Summary
            role={role}
            change={interviews.length > 1 ? last.overall - first.overall : null}
          />
          <Card>
            <CardTitle>Overall score</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              Out of 100. The hollow point is your baseline.
            </p>
            <TrendChart interviews={interviews} />
          </Card>
          {interviews.length > 1 && <Compare first={first} last={last} />}
        </>
      ) : (
        <Card className="space-y-4">
          <p>
            {notCounted > 0
              ? 'None of your interviews for this role covered every question with a score, so there is nothing to compare yet. Your first complete one becomes the baseline.'
              : 'No mock interviews yet for this role. Your first one becomes the baseline, and every later one is compared with it.'}
          </p>
          <Button asChild>
            <Link href={`/interviews?role=${role.roleId}`}>Take your baseline</Link>
          </Button>
        </Card>
      )}
      {topics.length > 0 && (
        <Section
          title="Topics"
          help="How correct your technical answers were, from 1 to 5. The line marks the first time a topic came up."
        >
          <Card className="grid gap-6 sm:grid-cols-2">
            {topics.map(({ topic, latest, first: earlier }) => (
              <ScoreBar
                key={topic}
                label={STUDY_TOPIC_LABELS[topic]}
                score={latest}
                earlier={earlier}
                earlierLabel="First time"
              />
            ))}
          </Card>
        </Section>
      )}
    </>
  );
}

function Summary({ role, change }: { role: RoleProgress; change: number | null }) {
  const { readiness, interviews, notCounted } = role;
  const band = readiness === null ? null : BANDS[scoreBand(readiness)];
  const averaged = Math.min(RECENT_INTERVIEWS, interviews.length);
  return (
    <div className="grid gap-6 sm:grid-cols-3">
      <Fact
        value={
          <>
            {readiness}
            <span className="text-base font-medium text-muted-foreground"> / 100</span>
          </>
        }
        badge={band && <Badge variant={band.tone}>{band.label}</Badge>}
        label="Readiness"
        detail={
          averaged === 1
            ? 'Your score so far'
            : `Average of your latest ${averaged} complete interviews`
        }
      />
      <Fact
        value={interviews.length}
        label={interviews.length === 1 ? 'Complete interview' : 'Complete interviews'}
        detail={
          notCounted > 0
            ? `${notCounted} more ended early or had no score, so not counted`
            : 'Only complete interviews count'
        }
      />
      <Fact
        value={change === null ? '–' : signed.format(change)}
        label="Since your baseline"
        detail={
          change === null
            ? 'Take a second interview to see a change'
            : 'Points between your first and latest'
        }
      />
    </div>
  );
}

function Fact({
  value,
  badge,
  label,
  detail,
}: {
  value: ReactNode;
  badge?: ReactNode;
  label: string;
  detail: string;
}) {
  return (
    <Card>
      <h2 className="text-sm font-semibold">{label}</h2>
      <div className="mt-2 flex items-center gap-3">
        <p className="text-3xl font-extrabold">{value}</p>
        {badge}
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{detail}</p>
    </Card>
  );
}

function Compare({ first, last }: { first: CountedInterview; last: CountedInterview }) {
  const delivery =
    first.delivery && last.delivery
      ? [
          {
            label: 'Words in an average answer',
            from: first.delivery.wordsPerAnswer,
            to: last.delivery.wordsPerAnswer,
          },
          {
            label: 'Filler words per 100',
            from: first.delivery.fillersPer100,
            to: last.delivery.fillersPer100,
          },
          {
            label: 'Hedges per 100 words',
            from: first.delivery.hedgesPer100,
            to: last.delivery.hedgesPer100,
          },
        ]
      : [];
  return (
    <Section
      title="Latest and baseline"
      help="Your latest interview, from 1 to 5. The line on each bar marks your baseline."
    >
      <ScoreGroups
        scores={last.dimensions.map(({ dimension, score }) => ({
          dimension,
          score,
          baseline: first.dimensions.find((one) => one.dimension === dimension)?.score ?? null,
        }))}
      />
      {delivery.length > 0 && (
        <Card>
          <dl className="grid gap-6 sm:grid-cols-3">
            {delivery.map(({ label, from, to }) => (
              <div key={label} className="flex flex-col-reverse justify-end">
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="text-xl font-bold">
                  {from} to {to}
                </dd>
              </div>
            ))}
          </dl>
        </Card>
      )}
    </Section>
  );
}

function Section({ title, help, children }: { title: string; help: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-xl font-bold">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{help}</p>
      </div>
      {children}
    </section>
  );
}
