'use client';

import { errorMessage, useAiUsage } from '@sanvad/api-client';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Label, Select } from '@/components/ui/field';

const count = new Intl.NumberFormat('en-IN');
const usd = (microUsd: number, digits = 2): string => `$${(microUsd / 1_000_000).toFixed(digits)}`;
const perUnit = (microUsd: number, units: number): string =>
  units === 0 ? 'None yet' : usd(microUsd / units, 4);

export function AiUsageReport() {
  const [days, setDays] = useState(7);
  const { data, error } = useAiUsage(days);
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-bold">AI usage and cost</h1>
        <div>
          <Label htmlFor="days">Period</Label>
          <Select id="days" value={days} onChange={(event) => setDays(Number(event.target.value))}>
            <option value={1}>Last 24 hours</option>
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
          </Select>
        </div>
      </div>
      {error && (
        <Alert tone="error" className="mt-6">
          {errorMessage(error)}
        </Alert>
      )}
      {data && (
        <>
          <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-4">
            {[
              ['Total spend', usd(data.totalCostMicroUsd)],
              ['Evaluated answers', count.format(data.evaluatedAnswers)],
              ['Cost per answer', perUnit(data.totalCostMicroUsd, data.evaluatedAnswers)],
              ['Cost per active person', perUnit(data.totalCostMicroUsd, data.activeUsers)],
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
            aria-label="Usage by model"
          >
            <table className="w-full text-sm tabular-nums">
              <thead className="border-b text-left">
                <tr>
                  {[
                    'Call',
                    'Model',
                    'Calls',
                    'Failed',
                    'Refused',
                    'Input',
                    'Cached',
                    'Output',
                    'Total',
                    'Cost',
                    'Avg time',
                  ].map((heading) => (
                    <th
                      key={heading}
                      scope="col"
                      className="px-3 py-2 font-semibold whitespace-nowrap"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.rows.map((row) => (
                  <tr key={`${row.callType} ${row.model}`}>
                    {[
                      row.callType,
                      row.model,
                      count.format(row.calls),
                      count.format(row.failures),
                      count.format(row.refusals),
                      count.format(row.inputTokens),
                      count.format(row.cachedInputTokens),
                      count.format(row.outputTokens),
                      count.format(row.totalTokens),
                      usd(row.costMicroUsd, 4),
                      `${(row.averageLatencyMs / 1_000).toFixed(1)} s`,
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
              <p className="p-4 text-muted-foreground">No AI calls in this period.</p>
            )}
          </div>
        </>
      )}
    </>
  );
}
