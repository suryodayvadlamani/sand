import type { Metadata } from 'next';
import Link from 'next/link';
import { PLANS, SIGNUP_GRANT_CREDITS } from '@sanvad/domain';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export const metadata: Metadata = {
  title: 'Pricing',
  description:
    'Start with free scored answers. One credit is one evaluated answer, and unfinished feedback is never charged.',
  alternates: { canonical: '/pricing' },
};

const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const QUESTIONS = [
  {
    question: 'What is a credit?',
    answer:
      'One credit is one evaluated answer. Reading questions, asking for hints and skipping are free.',
  },
  {
    question: 'What if feedback fails?',
    answer:
      'The credit comes back by itself. Sending the same answer again after a lost connection is not charged twice.',
  },
  {
    question: 'When can I buy the 30-day plan?',
    answer:
      'It is not on sale yet. The number of answers it includes will be shown here before it opens.',
  },
];

export default function PricingPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
      <h1 className="text-4xl font-extrabold">Pay for practice, not promises</h1>
      <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
        Start free and see whether the feedback helps you. Buy more only if it does.
      </p>
      <div className="mt-10 grid gap-6 md:grid-cols-2">
        {PLANS.map((plan) => (
          <Card key={plan.id} className="flex flex-col">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">{plan.name}</h2>
              {plan.id === 'monthly' && <Badge>Not on sale yet</Badge>}
            </div>
            <p className="mt-4 text-4xl font-extrabold tabular-nums">
              {rupees.format(plan.priceInr)}
              {plan.id === 'monthly' && (
                <span className="text-base font-medium text-muted-foreground">
                  {' '}
                  for {plan.period}
                </span>
              )}
            </p>
            <p className="mt-3 flex-1 text-muted-foreground">{plan.summary}</p>
            {plan.id === 'free' && (
              <>
                <p className="mt-3 font-semibold">{SIGNUP_GRANT_CREDITS} evaluated answers</p>
                <Button asChild className="mt-6">
                  <Link href="/sign-in">Start free</Link>
                </Button>
              </>
            )}
          </Card>
        ))}
      </div>
      <h2 className="mt-16 text-2xl font-bold">Questions</h2>
      <dl className="mt-6 space-y-6">
        {QUESTIONS.map(({ question, answer }) => (
          <div key={question}>
            <dt className="font-semibold">{question}</dt>
            <dd className="mt-1 text-muted-foreground">{answer}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
