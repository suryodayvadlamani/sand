'use client';

import { errorMessage, useDeleteTailoredResume } from '@sanvad/api-client';
import type { TailoredResume } from '@sanvad/contracts';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

/** One saved version: what changed, what to check, and the text to copy or download. */
export function TailoredResumeVersion({
  version,
  startOpen = false,
}: {
  version: TailoredResume;
  startOpen?: boolean;
}) {
  const remove = useDeleteTailoredResume();
  const [open, setOpen] = useState(startOpen);
  const [confirming, setConfirming] = useState(false);
  const created = date.format(new Date(version.createdAt));
  return (
    <article aria-label={`Version from ${created}`} className="space-y-4 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">{created}</p>
          <p className="text-sm break-words text-muted-foreground">Based on {version.basedOn}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? 'Hide' : 'View'}
          </Button>
          {confirming ? (
            <>
              <Button
                size="sm"
                variant="destructive"
                disabled={remove.isPending}
                onClick={() => remove.mutate(version.id)}
              >
                Yes, delete
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
                Keep it
              </Button>
            </>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => setConfirming(true)}>
              Delete
            </Button>
          )}
        </div>
      </div>
      {remove.error && <Alert tone="error">{errorMessage(remove.error)}</Alert>}
      {open && <Content version={version} />}
    </article>
  );
}

function Content({ version }: { version: TailoredResume }) {
  return (
    <div className="space-y-4">
      {version.simulated && (
        <Alert>
          This is a simulated version for local testing. No AI model read your resume or the job.
        </Alert>
      )}
      <p>{version.summary}</p>
      <Checks checks={version.checks} />
      <Notes title="What changed" items={version.changes} />
      <Notes
        title="Asked for, but not in your resume"
        hint="These were left out. If you have done one of them, add it to your original resume and tailor it again."
        items={version.gaps}
      />
      <p className="rounded-md bg-muted p-4 text-sm leading-relaxed break-words whitespace-pre-wrap">
        {version.text}
      </p>
      <TakeAway version={version} />
    </div>
  );
}

function Checks({ checks }: { checks: TailoredResume['checks'] }) {
  const found = [
    { label: 'Numbers that are not in your original', items: checks.figures },
    { label: 'Skills that your original does not name', items: checks.terms },
    { label: 'Contact details that were left out', items: checks.missingContacts },
  ].filter(({ items }) => items.length > 0);
  if (found.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Read it through before you send it. You are the best judge of whether every line is true.
      </p>
    );
  }
  return (
    <Alert>
      <p className="font-semibold">Check these before you send it</p>
      <ul className="mt-1 list-disc space-y-1 pl-5 break-words">
        {found.map(({ label, items }) => (
          <li key={label}>
            {label}: {items.join(', ')}
          </li>
        ))}
      </ul>
    </Alert>
  );
}

function Notes({ title, hint, items }: { title: string; hint?: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h3 className="text-sm font-semibold">{title}</h3>
      {hint && <p className="mt-1 text-sm text-muted-foreground">{hint}</p>}
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm break-words">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function TakeAway({ version }: { version: TailoredResume }) {
  const [copied, setCopied] = useState<'yes' | 'failed'>();
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(version.text);
      setCopied('yes');
    } catch {
      setCopied('failed');
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" onClick={copy}>
        Copy text
      </Button>
      <Button size="sm" variant="outline" onClick={() => download(version)}>
        Download as text
      </Button>
      <span role="status" className="text-sm text-muted-foreground">
        {copied === 'yes' && 'Copied'}
        {copied === 'failed' && 'Could not copy. Download it instead.'}
      </span>
    </div>
  );
}

function download({ role, text }: TailoredResume): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `Resume for ${role.title.replace(/[^\p{L}\p{N} ]+/gu, ' ').trim()}.txt`;
  link.click();
  URL.revokeObjectURL(url);
}
