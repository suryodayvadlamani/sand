/** How many of a role's required skills the profile shows. */
export function MatchBar({ percent }: { percent: number }) {
  return (
    <div>
      <div className="flex justify-between gap-3 text-sm">
        <span>Skills your profile shows</span>
        <span className="font-semibold tabular-nums">{percent}%</span>
      </div>
      <div
        role="meter"
        aria-label="Skills your profile shows"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="mt-2 h-2 overflow-hidden rounded-sm bg-secondary"
      >
        <div className="h-full bg-primary" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
