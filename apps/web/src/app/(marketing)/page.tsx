import type { Metadata } from 'next';
import Link from 'next/link';
import {
  EVALUATION_COST_CREDITS,
  overallScore,
  SIGNUP_GRANT_CREDITS,
  scoreBand,
} from '@sanvad/domain';
import { JsonLd } from '@/components/json-ld';
import { ScoreSummary } from '@/components/practice/score-summary';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { env } from '@/lib/env';
import { SITE } from '@/lib/site';

export const metadata: Metadata = { alternates: { canonical: '/' } };

const exampleScores = { relevance: 4, structure: 3, evidence: 2, depth: 3, clarity: 4 };
const exampleOverall = overallScore(exampleScores);

const STEPS = [
  {
    title: 'Answer a question',
    body: 'Pick up a real interview question and write what you would say. Stuck? Ask for a hint, or skip it.',
  },
  {
    title: 'Read feedback on your answer',
    body: 'Five scores against a fixed rubric, plus what worked and what an interviewer would still be wondering.',
  },
  {
    title: 'Try again with one change',
    body: 'Each review ends with the one thing to fix next. Retry the same question and compare.',
  },
];

const PROMISES = [
  {
    title: 'Content, not accent',
    body: 'Scores look at what you said. Grammar, accent and fluency in English are not marked down.',
  },
  {
    title: 'Nothing made up',
    body: 'Suggested answers use only facts you gave. Missing details appear as blanks for you to fill.',
  },
  {
    title: 'No charge for failures',
    body: 'If feedback does not finish, your credit comes back automatically.',
  },
  {
    title: 'Your data stays yours',
    body: 'Download everything or delete your account from settings, without asking anyone.',
  },
];

export default function HomePage() {
  return (
    <>
      <JsonLd
        data={{
          '@type': 'WebSite',
          name: SITE.name,
          url: env.siteUrl,
          description: SITE.description,
        }}
      />
      <section className="mx-auto grid max-w-6xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:py-24">
        <div>
          <h1 className="text-4xl font-extrabold sm:text-5xl">{SITE.tagline}</h1>
          <p className="mt-5 max-w-xl text-lg text-muted-foreground">{SITE.description}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href="/sign-in">Start practising</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/pricing">See pricing</Link>
            </Button>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            {SIGNUP_GRANT_CREDITS / EVALUATION_COST_CREDITS} scored answers free. No card needed.
          </p>
        </div>
        <Card aria-label="Example of feedback" role="group" className="space-y-5">
          <div>
            <p className="text-sm font-semibold text-accent-text">Example</p>
            <p className="mt-1 text-lg font-semibold">
              Tell me about a deadline you were at risk of missing.
            </p>
            <p className="mt-2 border-l-2 border-accent pl-3 text-sm text-muted-foreground">
              “We were two weeks behind, so I spoke to the client early and we agreed to launch
              payments first. The rest followed later and they were happy.”
            </p>
          </div>
          <ScoreSummary
            scores={exampleScores}
            overall={exampleOverall}
            band={scoreBand(exampleOverall)}
          />
          <p className="text-sm">
            <strong>Change next time:</strong> replace “they were happy” with something you can
            prove, such as how many customers paid in the first week.
          </p>
        </Card>
      </section>

      <section className="border-y bg-card">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 className="text-3xl font-bold">How it works</h2>
          <ol className="mt-8 grid gap-8 md:grid-cols-3">
            {STEPS.map(({ title, body }, index) => (
              <li key={title}>
                <span
                  aria-hidden
                  className="flex size-9 items-center justify-center rounded-md bg-primary font-bold text-primary-foreground"
                >
                  {index + 1}
                </span>
                <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-muted-foreground">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="text-3xl font-bold">What you can count on</h2>
        <dl className="mt-8 grid gap-x-12 gap-y-8 sm:grid-cols-2">
          {PROMISES.map(({ title, body }) => (
            <div key={title}>
              <dt className="text-lg font-semibold">{title}</dt>
              <dd className="mt-1 text-muted-foreground">{body}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}
