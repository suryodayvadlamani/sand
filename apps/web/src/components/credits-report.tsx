'use client';

import { errorMessage, useAddTestCredits, useCredits } from '@sanvad/api-client';
import type { LedgerEntry } from '@sanvad/contracts';
import { creditActivity, MOCK_INTERVIEW_COST_CREDITS, TEST_TOP_UP_CREDITS } from '@sanvad/domain';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

const dateTime = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
const signed = new Intl.NumberFormat('en-IN', { signDisplay: 'exceptZero' });

const describe = ({ kind, reason }: LedgerEntry): string => {
  // Interviews describe themselves. Practice entries are worded for the ledger.
  if (/interview/i.test(reason)) return reason;
  if (kind === 'reserve') return 'Answer sent for feedback';
  if (kind === 'release') return 'Credit returned because feedback did not finish';
  return reason;
};

function TestTopUp() {
  const topUp = useAddTestCredits();
  return (
    <div className="mt-4 border-t pt-4">
      <Button disabled={topUp.isPending} onClick={() => topUp.mutate()}>
        Add {TEST_TOP_UP_CREDITS} test credits
      </Button>
      <p className="mt-2 text-sm text-muted-foreground">
        Free, for testing. This button does not appear in production.
      </p>
      {topUp.error && (
        <Alert tone="error" className="mt-3">
          {errorMessage(topUp.error)}
        </Alert>
      )}
    </div>
  );
}

/** What the person has left, how credits work, and every change to the balance. */
export function CreditsReport() {
  const { data, error } = useCredits();
  return (
    <>
      <h1 className="text-2xl font-bold">Your credits</h1>
      {error && (
        <Alert tone="error" className="mt-6">
          {errorMessage(error)}
        </Alert>
      )}
      {data && (
        <>
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <Card>
              <h2 className="text-sm text-muted-foreground">Credits left</h2>
              <p className="mt-1 text-4xl font-extrabold tabular-nums">{data.balance}</p>
              <p className="mt-2 text-sm text-muted-foreground">
                {data.balance > 0
                  ? `Enough for ${data.balance} more ${data.balance === 1 ? 'answer' : 'answers'} with feedback.`
                  : 'You need a credit to get feedback on another answer.'}
              </p>
              <p className="mt-4 text-sm text-muted-foreground">Credits are not on sale yet.</p>
              {data.testTopUpAvailable && <TestTopUp />}
            </Card>
            <Card>
              <h2 className="font-semibold">How credits work</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                <li>One credit gets you feedback on one answer.</li>
                <li>
                  A mock interview holds {MOCK_INTERVIEW_COST_CREDITS} credits, one per question.
                  You get back any that are not scored.
                </li>
                <li>Questions, hints and skips are free.</li>
                <li>If feedback fails, the credit comes back by itself.</li>
              </ul>
            </Card>
          </div>
          <h2 className="mt-10 text-xl font-bold">Credit activity</h2>
          <p className="mt-1 text-sm text-muted-foreground">Your latest changes, newest first.</p>
          <div
            className="mt-4 overflow-x-auto rounded-xl border bg-card"
            tabIndex={0}
            role="region"
            aria-label="Credit activity"
          >
            <table className="w-full text-sm">
              <thead className="border-b text-left">
                <tr>
                  <th scope="col" className="px-3 py-2 font-semibold">
                    What happened
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">
                    Change
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">
                    Balance
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {creditActivity(data.balance, data.entries).map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-3 py-2">
                      {describe(entry)}
                      <span className="block text-muted-foreground">
                        {dateTime.format(new Date(entry.createdAt))}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">
                      {signed.format(entry.amount)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{entry.balanceAfter}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
