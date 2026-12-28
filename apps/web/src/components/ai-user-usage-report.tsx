'use client';

import type { UsagePeriod } from '@sanvad/domain';
import { errorMessage, useAiUserUsage } from '@sanvad/api-client';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/field';

const count = new Intl.NumberFormat('en-IN');
const usd = (microUsd: number): string => `$${(microUsd / 1_000_000).toFixed(4)}`;

/** How far back each choice looks, counting the current period. */
const RANGES: Record<UsagePeriod, { periods: number; label: string }> = {
  day: { periods: 30, label: 'Per day, last 30 days' },
  week: { periods: 12, label: 'Per week, last 12 weeks' },
  month: { periods: 12, label: 'Per month, last 12 months' },
};

/** Tokens and cost per person per period, for spotting heavy use. */
export function AiUserUsageReport() {
  const [period, setPeriod] = useState<UsagePeriod>('day');
  const [userId, setUserId] = useState('');
  const [draft, setDraft] = useState('');
  const { data, error } = useAiUserUsage({
    period,
    periods: RANGES[period].periods,
    ...(userId && { userId }),
  });

  return (
    <section className="mt-10" aria-labelledby="per-person">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="per-person" className="text-xl font-bold">
          Tokens per person
        </h2>
        <div className="flex flex-wrap items-end gap-4">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setUserId(draft.trim());
            }}
            className="flex items-end gap-2"
          >
            <div>
              <Label htmlFor="usage-user">User id</Label>
              <Input
                id="usage-user"
                value={draft}
                placeholder="Everyone"
                onChange={(event) => setDraft(event.target.value)}
              />
            </div>
            <Button type="submit" variant="outline">
              Filter
            </Button>
          </form>
          <div>
            <Label htmlFor="usage-period">Grouping</Label>
            <Select
              id="usage-period"
              value={period}
              onChange={(event) => setPeriod(event.target.value as UsagePeriod)}
            >
              {(Object.keys(RANGES) as UsagePeriod[]).map((key) => (
                <option key={key} value={key}>
                  {RANGES[key].label}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>
      {error && (
        <Alert tone="error" className="mt-6">
          {errorMessage(error)}
        </Alert>
      )}
      {data && (
        <div
          className="mt-6 overflow-x-auto rounded-xl border bg-card"
          tabIndex={0}
          role="region"
          aria-label="Tokens per person"
        >
          <table className="w-full text-sm tabular-nums">
            <thead className="border-b text-left">
              <tr>
                {['Starting', 'User id', 'Calls', 'Input', 'Cached', 'Output', 'Total', 'Cost'].map(
                  (heading) => (
                    <th
                      key={heading}
                      scope="col"
                      className="px-3 py-2 font-semibold whitespace-nowrap"
                    >
                      {heading}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.rows.map((row) => (
                <tr key={`${row.periodStart} ${row.userId}`}>
                  {[
                    row.periodStart,
                    row.userId,
                    count.format(row.calls),
                    count.format(row.inputTokens),
                    count.format(row.cachedInputTokens),
                    count.format(row.outputTokens),
                    count.format(row.totalTokens),
                    usd(row.costMicroUsd),
                  ].map((value, index) => (
                    <td
                      key={index}
                      className={`px-3 py-2 whitespace-nowrap${index === 1 ? ' font-mono' : ''}`}
                    >
                      {value}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {data.rows.length === 0 && (
            <p className="p-4 text-muted-foreground">No AI calls in this period.</p>
          )}
          {data.truncated && (
            <p className="border-t p-4 text-muted-foreground">
              Showing the first {count.format(data.rows.length)} rows. Filter by user id or choose a
              shorter grouping to see the rest.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
