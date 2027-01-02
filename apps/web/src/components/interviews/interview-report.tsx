import {
  BANDS,
  INTERVIEW_DIMENSION_LABELS,
  INTERVIEW_GROUP_LABELS,
  INTERVIEW_KIND_LABELS,
  OUTCOMES,
} from '@sanvad/api-client/labels';
import type { Interview, InterviewReport, InterviewTurn, StudyGap } from '@sanvad/contracts';
import {
  INTERVIEW_DIMENSION_GROUPS,
  MAX_DIMENSION_SCORE,
  MIN_DIMENSION_SCORE,
  scoreBand,
  STUDY_RESOURCES,
  type InterviewDimension,
  type InterviewDimensionGroup,
} from '@sanvad/domain';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { QuestionFeedback } from './question-feedback';

const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' });
const signed = new Intl.NumberFormat('en-IN', { signDisplay: 'exceptZero' });
const GROUPS = Object.keys(INTERVIEW_DIMENSION_GROUPS) as InterviewDimensionGroup[];

export function InterviewReportView({ interview }: { interview: Interview }) {
  const { report, role, kind, startedAt, questionCount } = interview;
  if (!report) return null;
  const answered = report.questions.filter(({ status }) => status !== 'not_answered').length;
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{role.title}: interview report</h1>
          <p className="mt-1 text-muted-foreground">
            {INTERVIEW_KIND_LABELS[kind]}, {date.format(new Date(startedAt))}
          </p>
        </div>
        <Button asChild>
          <Link href={`/interviews?role=${role.id}`}>Take another</Link>
        </Button>
      </div>
      {interview.simulated && (
        <Alert>
          This is a simulated report for local testing. No AI model read the answers, so ignore the
          scores.
        </Alert>
      )}
      {answered < questionCount && (
        <Alert>
          You ended after {answered} of {questionCount} questions, so this report covers only those.
        </Alert>
      )}
      <Card className="space-y-6">
        <Overall report={report} />
        <p className="text-lg leading-relaxed">{report.headline}</p>
        <div className="grid gap-6 md:grid-cols-3">
          <Points title="Strengths" items={report.strengths} />
          <Points title="Fix first" items={report.fixFirst} />
          <Points title="Next steps" items={report.nextSteps} />
        </div>
      </Card>
      <Scores report={report} />
      {report.delivery && <Delivery delivery={report.delivery} />}
      <Study gaps={report.questions.flatMap(({ evaluation }) => evaluation?.gaps ?? [])} />
      <Questions report={report} turns={interview.turns} />
    </div>
  );
}

function Overall({ report }: { report: InterviewReport }) {
  const { overall, baselineOverall, isBaseline } = report;
  if (overall === null) return <p className="font-semibold">No score this time</p>;
  const band = BANDS[scoreBand(overall)];
  return (
    <div>
      <div className="flex items-center gap-3">
        <p className="text-3xl font-extrabold tabular-nums">
          {overall}
          <span className="text-base font-medium text-muted-foreground"> / 100</span>
        </p>
        <Badge variant={band.tone}>{band.label}</Badge>
      </div>
      {isBaseline && (
        <p className="mt-2 text-sm text-muted-foreground">
          This is your baseline for this role. Later interviews are compared with it.
        </p>
      )}
      {baselineOverall !== null && (
        <p className="mt-2 text-sm text-muted-foreground">
          {overall === baselineOverall
            ? 'The same as your baseline'
            : `${signed.format(overall - baselineOverall)} compared with your baseline of ${baselineOverall}`}
        </p>
      )}
    </div>
  );
}

function Points({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <section>
      <h2 className="font-semibold">{title}</h2>
      <ul className="mt-2 list-disc space-y-1.5 pl-5 marker:text-muted-foreground">
        {items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

function Scores({ report }: { report: InterviewReport }) {
  const groups = GROUPS.map((group) => {
    const members: readonly InterviewDimension[] = INTERVIEW_DIMENSION_GROUPS[group];
    return {
      group,
      rows: report.dimensions.filter(({ dimension }) => members.includes(dimension)),
    };
  }).filter(({ rows }) => rows.length > 0);
  if (groups.length === 0) return null;
  const compared = report.dimensions.some(({ baseline }) => baseline !== null);
  return (
    <Section title="Scores">
      <p className="text-sm text-muted-foreground">
        From {MIN_DIMENSION_SCORE} to {MAX_DIMENSION_SCORE}, averaged over your answers.
        {compared && ' The line on each bar marks your baseline.'}
      </p>
      <div className="grid items-start gap-6 md:grid-cols-3">
        {groups.map(({ group, rows }) => (
          <Card key={group} className="space-y-4">
            <CardTitle>{INTERVIEW_GROUP_LABELS[group]}</CardTitle>
            {rows.map((row) => (
              <ScoreBar key={row.dimension} {...row} />
            ))}
          </Card>
        ))}
      </div>
    </Section>
  );
}

const percent = (score: number): string => `${(score / MAX_DIMENSION_SCORE) * 100}%`;

function ScoreBar({ dimension, score, baseline }: InterviewReport['dimensions'][number]) {
  const label = INTERVIEW_DIMENSION_LABELS[dimension];
  return (
    <div>
      <div className="flex justify-between gap-3 text-sm">
        <span>{label}</span>
        <span className="font-semibold tabular-nums">{score.toFixed(1)}</span>
      </div>
      <div className="relative mt-1.5">
        <div
          role="meter"
          aria-label={label}
          aria-valuemin={MIN_DIMENSION_SCORE}
          aria-valuemax={MAX_DIMENSION_SCORE}
          aria-valuenow={score}
          className="h-2 overflow-hidden rounded-sm bg-secondary"
        >
          <div className="h-full bg-primary" style={{ width: percent(score) }} />
        </div>
        {baseline !== null && (
          <span
            aria-hidden
            className="absolute -top-1 h-4 w-0.5 bg-foreground"
            style={{ left: percent(baseline) }}
          />
        )}
      </div>
      {baseline !== null && (
        <p className="mt-1 text-xs text-muted-foreground">Baseline {baseline.toFixed(1)}</p>
      )}
    </div>
  );
}

function Delivery({ delivery }: { delivery: NonNullable<InterviewReport['delivery']> }) {
  const facts = [
    { value: delivery.wordsPerAnswer, label: 'words in an average answer' },
    { value: delivery.fillersPer100, label: 'filler words per 100, such as “basically”' },
    { value: delivery.hedgesPer100, label: 'hedges per 100 words, such as “I think”' },
  ];
  return (
    <Section title="How you put it">
      <Card>
        <dl className="grid gap-6 sm:grid-cols-3">
          {facts.map(({ value, label }) => (
            <div key={label} className="flex flex-col-reverse justify-end">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="text-3xl font-extrabold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </Section>
  );
}

/** One card per topic, so the same gap in two answers is read once. */
function Study({ gaps }: { gaps: StudyGap[] }) {
  const topics = [...new Set(gaps.map(({ topic }) => topic))];
  if (topics.length === 0) return null;
  return (
    <Section title="What to study">
      <div className="grid items-start gap-6 md:grid-cols-2">
        {topics.map((topic) => {
          const resource = STUDY_RESOURCES[topic];
          return (
            <Card key={topic} className="space-y-4">
              {gaps
                .filter((gap) => gap.topic === topic)
                .filter(
                  ({ label }, index, all) =>
                    all.findIndex((other) => other.label === label) === index,
                )
                .map(({ label, explanation }, index) => (
                  <div key={index}>
                    <h3 className="font-semibold">{label}</h3>
                    <p className="mt-1 text-sm">{explanation}</p>
                  </div>
                ))}
              {resource && (
                <p className="text-sm text-muted-foreground">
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
            </Card>
          );
        })}
      </div>
    </Section>
  );
}

const STATUS_LABELS = {
  skipped: 'Skipped',
  not_scored: 'Could not be scored',
  not_answered: 'Not answered',
} as const;

function Questions({ report, turns }: { report: InterviewReport; turns: InterviewTurn[] }) {
  return (
    <Section title="Question by question">
      {report.questions.map(({ number, text, status, evaluation }) => {
        const outcome = evaluation && OUTCOMES[evaluation.outcome];
        return (
          <details key={number} open={number === 1} className="rounded-xl border bg-card p-6">
            <summary className="cursor-pointer">
              <span className="font-semibold">
                {number}. {text}
              </span>
              <span className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                {outcome ? (
                  <Badge variant={outcome.tone}>{outcome.label}</Badge>
                ) : (
                  status !== 'scored' && <Badge>{STATUS_LABELS[status]}</Badge>
                )}
                {evaluation && (
                  <span className="font-semibold tabular-nums">{evaluation.overall} / 100</span>
                )}
              </span>
            </summary>
            <QuestionFeedback
              turns={turns.filter(({ questionNumber }) => questionNumber === number)}
              evaluation={evaluation}
            />
          </details>
        );
      })}
    </Section>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-bold">{title}</h2>
      {children}
    </section>
  );
}
