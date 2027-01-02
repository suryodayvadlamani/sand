import type { CountedInterview } from '@sanvad/contracts';
import Link from 'next/link';
import { cn } from '@/lib/utils';

const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' });
const TICKS = [100, 75, 50, 25, 0];
/** More than this and the points are too close together to tap. */
const MAX_POINTS = 12;

/** Overall scores over time. Every point opens its report, and the table below has them all. */
export function TrendChart({ interviews }: { interviews: CountedInterview[] }) {
  const baselineId = interviews[0]?.id;
  const shown = interviews.slice(-MAX_POINTS).map((interview, index, all) => ({
    ...interview,
    x: all.length === 1 ? 50 : (index / (all.length - 1)) * 100,
    y: 100 - interview.overall,
    isEnd: index === 0 || index === all.length - 1,
  }));
  const first = shown[0];
  const last = shown.at(-1);
  if (!first || !last) return null;
  return (
    <div>
      <div className="flex gap-3 pt-6">
        <div aria-hidden className="relative h-56 w-7 text-right text-xs text-muted-foreground">
          {TICKS.map((tick) => (
            <span
              key={tick}
              className="absolute right-0 -translate-y-1/2 tabular-nums"
              style={{ top: `${100 - tick}%` }}
            >
              {tick}
            </span>
          ))}
        </div>
        <div className="relative h-56 grow">
          {TICKS.map((tick) => (
            <span
              key={tick}
              aria-hidden
              className="absolute inset-x-0 border-t"
              style={{ top: `${100 - tick}%` }}
            />
          ))}
          <div className="absolute inset-y-0 right-5 left-5">
            <svg
              aria-hidden
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute size-full overflow-visible"
            >
              <polyline
                points={shown.map(({ x, y }) => `${x},${y}`).join(' ')}
                fill="none"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                className="stroke-primary"
              />
            </svg>
            <ul aria-label="Overall score for each interview">
              {shown.map(({ id, x, y, overall, endedAt, isEnd }) => (
                <li
                  key={id}
                  className="group absolute -translate-1/2"
                  style={{ left: `${x}%`, top: `${y}%` }}
                >
                  <Link
                    href={`/interviews/${id}`}
                    aria-label={`${overall} out of 100 on ${date.format(new Date(endedAt))}${id === baselineId ? ', your baseline' : ''}. Open report`}
                    className="flex size-6 items-center justify-center rounded-full"
                  >
                    <span
                      className={cn(
                        'size-3 rounded-full ring-2 ring-card group-hover:scale-125',
                        id === baselineId ? 'border-2 border-primary bg-card' : 'bg-primary',
                      )}
                    />
                  </Link>
                  {isEnd && (
                    <span
                      aria-hidden
                      className="absolute bottom-full left-1/2 -translate-x-1/2 text-sm font-semibold group-focus-within:invisible group-hover:invisible"
                    >
                      {overall}
                    </span>
                  )}
                  <span
                    aria-hidden
                    className={cn(
                      'pointer-events-none absolute bottom-full z-10 hidden rounded-md border bg-popover px-2 py-1 text-xs whitespace-nowrap text-popover-foreground group-focus-within:block group-hover:block',
                      x < 25 ? 'left-0' : x > 75 ? 'right-0' : 'left-1/2 -translate-x-1/2',
                    )}
                  >
                    <span className="font-semibold">{overall}</span>{' '}
                    {date.format(new Date(endedAt))}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      <div
        aria-hidden
        className="mt-4 ml-10 flex justify-between gap-3 text-xs text-muted-foreground"
      >
        <span>{date.format(new Date(first.endedAt))}</span>
        {shown.length > 1 && <span>{date.format(new Date(last.endedAt))}</span>}
      </div>
      {interviews.length > MAX_POINTS && (
        <p className="mt-3 text-sm text-muted-foreground">
          Your latest {MAX_POINTS} interviews. The table has all {interviews.length}.
        </p>
      )}
      <details className="mt-4">
        <summary className="cursor-pointer text-sm font-semibold">See as a table</summary>
        <table className="mt-3 w-full text-left text-sm">
          <thead>
            <tr className="border-b">
              <th className="py-2 font-semibold">Interview</th>
              <th className="py-2 text-right font-semibold">Score</th>
            </tr>
          </thead>
          <tbody>
            {interviews.map(({ id, endedAt, overall }) => (
              <tr key={id} className="border-b last:border-0">
                <td className="py-2">
                  {date.format(new Date(endedAt))}
                  {id === baselineId && ', baseline'}
                </td>
                <td className="py-2 text-right tabular-nums">{overall}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
