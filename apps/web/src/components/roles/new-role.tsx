'use client';

import { errorMessage, useAddRole } from '@sanvad/api-client';
import { PREPARATION_LIMITS } from '@sanvad/domain';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Label, Textarea } from '@/components/ui/field';

export function NewRole() {
  const router = useRouter();
  const add = useAddRole();
  const [title, setTitle] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [interviewDate, setInterviewDate] = useState('');
  const empty = title.trim() === '' && jobDescription.trim() === '';
  const working = add.isPending || add.isSuccess;

  const submit = async (): Promise<void> => {
    try {
      const role = await add.mutateAsync({
        title,
        jobDescription,
        interviewDate: interviewDate || null,
      });
      router.push(`/roles/${role.id}`);
    } catch {
      // Shown from the mutation state below.
    }
  };
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold">Add a role</h1>
      <p className="mt-2 mb-6 text-muted-foreground">
        Paste the job description, or type a role title and Sanvad uses what that job usually asks
        for.
      </p>
      <Card>
        <form
          className="space-y-5"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div>
            <Label htmlFor="title">Role title</Label>
            <Input
              id="title"
              value={title}
              maxLength={120}
              placeholder="Senior product manager"
              onChange={(event) => setTitle(event.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="jobDescription">Job description</Label>
            <Textarea
              id="jobDescription"
              rows={10}
              value={jobDescription}
              maxLength={PREPARATION_LIMITS.jobDescriptionMaxChars}
              onChange={(event) => setJobDescription(event.target.value)}
            />
          </div>
          <div className="max-w-xs">
            <Label htmlFor="interviewDate">Interview date (optional)</Label>
            <Input
              id="interviewDate"
              type="date"
              value={interviewDate}
              aria-describedby="interviewDate-help"
              onChange={(event) => setInterviewDate(event.target.value)}
            />
            <p id="interviewDate-help" className="mt-1 text-sm text-muted-foreground">
              Sets the length of your plan. Without a date you get four weeks.
            </p>
          </div>
          {add.error && <Alert tone="error">{errorMessage(add.error)}</Alert>}
          {working && (
            <p role="status" className="text-sm text-muted-foreground">
              Comparing your profile with the role and writing a plan. This can take up to a minute.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={empty || working}>
              Create my plan
            </Button>
            <Button asChild variant="ghost">
              <Link href="/practice">Skip for now</Link>
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
