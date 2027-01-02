'use client';

import { errorMessage, useAddResume, useDeleteResume, useResumes } from '@sanvad/api-client';
import type { Resume } from '@sanvad/contracts';
import { useState } from 'react';
import { ResumeUpload, type ResumeText } from '@/components/resume-upload';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' });

export function ResumeLibrary() {
  const resumes = useResumes();
  const add = useAddResume();
  const save = async (resume: ResumeText): Promise<void> => {
    try {
      await add.mutateAsync(resume);
    } catch {
      // Shown from the mutation state below.
    }
  };
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Resumes</h1>
        <p className="mt-2 text-muted-foreground">
          Files are read on your device. Only the text is saved here.
        </p>
      </div>
      <Card>
        <ResumeUpload onResume={save} busy={add.isPending} busyLabel="Saving your resume…" />
        {add.error && (
          <Alert tone="error" className="mt-4">
            {errorMessage(add.error)}
          </Alert>
        )}
      </Card>
      {resumes.error && <Alert tone="error">{errorMessage(resumes.error)}</Alert>}
      {resumes.data?.length === 0 && (
        <p className="text-muted-foreground">No resumes yet. Add one above.</p>
      )}
      {resumes.data?.map((resume) => (
        <ResumeCard key={resume.id} resume={resume} />
      ))}
    </div>
  );
}

function ResumeCard({ resume }: { resume: Resume }) {
  const remove = useDeleteResume();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-semibold break-words">{resume.title}</h2>
          <p className="text-sm text-muted-foreground">
            Added {date.format(new Date(resume.createdAt))}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? 'Hide text' : 'View text'}
          </Button>
          {confirming ? (
            <>
              <Button
                size="sm"
                variant="destructive"
                disabled={remove.isPending}
                onClick={() => remove.mutate(resume.id)}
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
      {remove.error && (
        <Alert tone="error" className="mt-4">
          {errorMessage(remove.error)}
        </Alert>
      )}
      {open && (
        <p className="mt-4 rounded-md bg-muted p-4 text-sm leading-relaxed break-words whitespace-pre-wrap">
          {resume.text}
        </p>
      )}
    </Card>
  );
}
