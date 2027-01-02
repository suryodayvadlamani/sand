'use client';

import { describeEvent, errorMessage, useJourney } from '@sanvad/api-client';
import type { JourneyEvent } from '@sanvad/contracts';
import { Star } from 'lucide-react';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';

const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' });

/** Where an event can be looked at again. A milestone's interview has an entry of its own. */
function linkFor(event: JourneyEvent): { href: string; label: string } | null {
  switch (event.kind) {
    case 'interview_done':
      return { href: `/interviews/${event.interviewId}`, label: 'Open report' };
    case 'coaching_done':
      return { href: `/coaching/${event.sessionId}`, label: 'See feedback' };
    case 'answer_scored':
      return { href: `/history/${event.attemptId}`, label: 'See feedback' };
    case 'role_added':
      return { href: `/roles/${event.role.id}`, label: 'Open plan' };
    default:
      return null;
  }
}

export function JourneyScreen() {
  const { data, error } = useJourney();
  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Your journey</h1>
        <p className="mt-2 text-muted-foreground">
          What you have done so far, newest first. Stars mark your milestones.
        </p>
      </div>
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      {!data && !error && (
        <p aria-busy="true" className="text-muted-foreground">
          Loading…
        </p>
      )}
      {data && (
        <ol className="ml-3 space-y-6 border-l pl-6">
          {data.events.map((event, index) => (
            <Event key={index} event={event} />
          ))}
        </ol>
      )}
      {data?.truncated && (
        <p className="text-sm text-muted-foreground">
          Showing your latest {data.events.length} entries.
        </p>
      )}
    </div>
  );
}

function Event({ event }: { event: JourneyEvent }) {
  const { title, detail } = describeEvent(event);
  const link = linkFor(event);
  return (
    <li className="relative">
      {event.kind === 'milestone' ? (
        <Star
          aria-label="Milestone"
          className="absolute top-0.5 -left-8.5 size-5 fill-warning text-warning"
        />
      ) : (
        <span
          aria-hidden
          className="absolute top-1.5 -left-7.5 size-3 rounded-full bg-primary ring-4 ring-background"
        />
      )}
      <time dateTime={event.at} className="text-sm text-muted-foreground">
        {date.format(new Date(event.at))}
      </time>
      <p className="font-semibold">{title}</p>
      {detail && <p className="text-sm text-muted-foreground">{detail}</p>}
      {link && (
        <Link
          href={link.href}
          className="mt-1 inline-block text-sm font-semibold text-primary underline"
        >
          {link.label}
        </Link>
      )}
    </li>
  );
}
