'use client';

import { errorMessage, useResumes, useTailoredResumes, useTailorResume } from '@sanvad/api-client';
import type { Resume, TargetRole } from '@sanvad/contracts';
import { PREPARATION_LIMITS } from '@sanvad/domain';
import Link from 'next/link';
import { useState } from 'react';
import { TailoredResumeVersion } from '@/components/tailored-resume';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Label, Select } from '@/components/ui/field';

/** Writes versions of a saved resume for this role, and keeps them. */
export function RoleResume({ role }: { role: TargetRole }) {
  const resumes = useResumes();
  const tailored = useTailoredResumes();
  const tailor = useTailorResume(role.id);
  const error = resumes.error ?? tailored.error;
  const versions = tailored.data?.filter((version) => version.role.id === role.id);
  return (
    <Card className="space-y-4">
      <CardTitle>Resume for this role</CardTitle>
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      {resumes.data?.length === 0 && (
        <p>
          <Link href="/resumes" className="text-primary underline">
            Add a resume
          </Link>{' '}
          first, then come back to tailor it to this job.
        </p>
      )}
      {resumes.data && resumes.data.length > 0 && versions && (
        <TailorForm
          resumes={resumes.data}
          full={versions.length >= PREPARATION_LIMITS.maxTailoredPerRole}
          pending={tailor.isPending}
          onTailor={(resumeId) => tailor.mutate(resumeId)}
        />
      )}
      {tailor.error && <Alert tone="error">{errorMessage(tailor.error)}</Alert>}
      {versions?.map((version) => (
        <TailoredResumeVersion
          key={version.id}
          version={version}
          startOpen={version.id === tailor.data?.id}
        />
      ))}
    </Card>
  );
}

function TailorForm({
  resumes,
  full,
  pending,
  onTailor,
}: {
  resumes: Resume[];
  full: boolean;
  pending: boolean;
  onTailor: (resumeId: string) => void;
}) {
  const [chosen, setChosen] = useState('');
  const resume = resumes.find(({ id }) => id === chosen) ?? resumes[0];
  if (full) {
    return (
      <p className="text-sm text-muted-foreground">
        You have {PREPARATION_LIMITS.maxTailoredPerRole} versions for this role, which is the most
        you can keep. Delete one to make another.
      </p>
    );
  }
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Reorders and rewords your resume for this job, using only what it already says. It uses no
        credits. Your resume text and the job description are sent to Claude, without your email,
        phone number or links.
      </p>
      {resumes.length > 1 && (
        <div>
          <Label htmlFor="base-resume">Start from</Label>
          <Select
            id="base-resume"
            value={resume?.id}
            onChange={(event) => setChosen(event.target.value)}
          >
            {resumes.map(({ id, title }) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </Select>
        </div>
      )}
      <Button disabled={pending || !resume} onClick={() => resume && onTailor(resume.id)}>
        {pending ? 'Writing your resume…' : 'Tailor my resume'}
      </Button>
      {pending && (
        <p role="status" className="text-sm text-muted-foreground">
          This can take a minute or two. Keep this page open.
        </p>
      )}
    </div>
  );
}
