'use client';

import { errorMessage, useAddResume, useDraftProfile } from '@sanvad/api-client';
import type { Profile } from '@sanvad/contracts';
import { useState, type ReactNode } from 'react';
import { ProfileForm } from '@/components/profile-form';
import { ResumeUpload, type ResumeText } from '@/components/resume-upload';
import { Alert } from '@/components/ui/alert';

/** The profile form, with the option to fill it from a resume first. */
export function ProfileEditor({
  profile,
  submitLabel,
  canRead,
  beforeRead,
  onSaved,
  canSubmit = true,
  children,
}: {
  profile: Profile | null;
  submitLabel: string;
  /** Whether the person has agreed to a resume being read by AI. */
  canRead: boolean;
  beforeRead?: () => Promise<void>;
  onSaved?: () => void | Promise<void>;
  canSubmit?: boolean;
  children?: ReactNode;
}) {
  const addResume = useAddResume();
  const draft = useDraftProfile();
  const [draftNumber, setDraftNumber] = useState(0);

  const fill = async (resume: ResumeText): Promise<void> => {
    try {
      await beforeRead?.();
      const { id } = await addResume.mutateAsync(resume);
      await draft.mutateAsync(id);
      setDraftNumber((current) => current + 1);
    } catch {
      // Shown from the mutation states below.
    }
  };
  const error = addResume.error ?? draft.error;
  return (
    <div className="space-y-6">
      <section aria-labelledby="from-resume" className="rounded-md border bg-muted p-4">
        <ResumeUpload
          onResume={fill}
          busy={addResume.isPending || draft.isPending}
          busyLabel="Reading your resume. This can take up to a minute."
          disabled={!canRead}
        >
          <div>
            <h2 id="from-resume" className="font-semibold">
              Start from your resume
            </h2>
            <p className="mt-1 text-sm">
              Upload a PDF, Word or text file and we fill in the form below. The file stays on your
              device. Its text is saved in your resume library and sent to Anthropic to read.
            </p>
          </div>
        </ResumeUpload>
        {error && (
          <Alert tone="error" className="mt-4">
            {errorMessage(error)}
          </Alert>
        )}
        {draft.data && (
          <Alert className="mt-4">
            {draft.data.simulated
              ? 'This is a simulated reading for local testing. No AI model read the resume.'
              : 'We filled in the form from your resume. Check it, fix anything wrong, then save.'}
          </Alert>
        )}
      </section>
      <ProfileForm
        key={draftNumber}
        profile={profile}
        draft={draft.data ?? null}
        submitLabel={submitLabel}
        canSubmit={canSubmit}
        {...(onSaved && { onSaved })}
      >
        {children}
      </ProfileForm>
    </div>
  );
}
