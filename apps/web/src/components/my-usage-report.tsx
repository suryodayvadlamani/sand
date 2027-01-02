'use client';

import type { UsagePeriod } from '@sanvad/domain';
import { errorMessage, useMyUsage } from '@sanvad/api-client';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Label, Select } from '@/components/ui/field';

const count = new Intl.NumberFormat('en-IN');
const usd = (microUsd: number): string => `$${(microUsd / 1_000_000).toFixed(4)}`;

/** How far back each choice looks, counting the current period. */
const RANGES: Record<UsagePeriod, { periods: number; label: string }> = {
  day: { periods: 30, label: 'Per day, last 30 days' },
  week: { periods: 12, label: 'Per week, last 12 weeks' },
  month: { periods: 12, label: 'Per month, last 12 months' },
};

/** The signed-in person's own AI tokens and cost. */
export function MyUsageReport() {
  const [period, setPeriod] = useState<UsagePeriod>('day');
  const { data, error } = useMyUsage({ period, periods: RANGES[period].periods });
  return (
    <details className="mt-10">
      <summary className="cursor-pointer font-semibold">
        Technical details: AI tokens and cost
      </summary>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Label htmlFor="my-usage-period">Grouping</Label>
          <Select
            id="my-usage-period"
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
      <p className="mt-2 text-sm text-muted-foreground">
        Tokens are the units the AI model reads and writes when it gives you feedback. The cost is
        what Sanvad pays for the AI. It is not charged to you or taken from your credits. Days,
        weeks and months are in UTC.
      </p>
      {error && (
        <Alert tone="error" className="mt-6">
          {errorMessage(error)}
        </Alert>
      )}
      {data && (
        <>
          <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-3">
            {[
              ['Feedback requests', count.format(data.totals.calls)],
              ['Total tokens', count.format(data.totals.totalTokens)],
              ['AI cost', usd(data.totals.costMicroUsd)],
            ].map(([label, value]) => (
              <div key={label} className="bg-card p-4">
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="mt-1 text-2xl font-bold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <div
            className="mt-6 overflow-x-auto rounded-xl border bg-card"
            tabIndex={0}
            role="region"
            aria-label="Your usage by period"
          >
            <table className="w-full text-sm tabular-nums">
              <thead className="border-b text-left">
                <tr>
                  {['Starting', 'Requests', 'Input', 'Cached', 'Output', 'Total', 'Cost'].map(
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
                  <tr key={row.periodStart}>
                    {[
                      row.periodStart,
                      count.format(row.calls),
                      count.format(row.inputTokens),
                      count.format(row.cachedInputTokens),
                      count.format(row.outputTokens),
                      count.format(row.totalTokens),
                      usd(row.costMicroUsd),
                    ].map((value, index) => (
                      <td key={index} className="px-3 py-2 whitespace-nowrap">
                        {value}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {data.rows.length === 0 && (
              <p className="p-4 text-muted-foreground">No AI feedback in this period.</p>
            )}
          </div>
        </>
      )}
    </details>
  );
}
