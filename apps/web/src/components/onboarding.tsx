'use client';

import { errorMessage, hasAiConsent, useMe, useRecordConsent } from '@sanvad/api-client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ProfileEditor } from '@/components/profile-editor';
import { Alert } from '@/components/ui/alert';

export function Onboarding() {
  const router = useRouter();
  const { data: me } = useMe();
  const consent = useRecordConsent();
  const [agreed, setAgreed] = useState(false);
  if (!me) return null;

  const recordConsent = async (): Promise<void> => {
    if (!hasAiConsent(me)) await consent.mutateAsync({ purpose: 'ai_processing', granted: true });
  };
  // Someone who only had to agree to a new notice goes back to the dashboard.
  const next = me.profile ? '/dashboard' : '/roles/new';
  const finish = async (): Promise<void> => {
    await recordConsent();
    router.replace(next);
  };
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-2xl font-bold">Tell Sanvad about your experience</h1>
      <p className="mt-2 mb-6 text-muted-foreground">
        Your feedback and prep plans are built from this. You can change it later.
      </p>
      <label className="mb-6 flex items-start gap-3 rounded-md border bg-card p-4">
        <input
          type="checkbox"
          className="mt-1 size-4 accent-primary"
          checked={agreed}
          onChange={(event) => setAgreed(event.target.checked)}
        />
        <span className="text-sm">
          I agree to Sanvad sending my answers, profile, resumes and job descriptions to Anthropic
          to write feedback and prep plans, as the{' '}
          <Link href="/privacy" target="_blank" className="text-primary underline">
            privacy notice
          </Link>{' '}
          describes. I can withdraw this in settings.
        </span>
      </label>
      {consent.error && (
        <Alert tone="error" className="mb-6">
          {errorMessage(consent.error)}
        </Alert>
      )}
      <ProfileEditor
        profile={me.profile}
        submitLabel="Save and continue"
        canRead={agreed}
        beforeRead={recordConsent}
        canSubmit={agreed}
        onSaved={finish}
      />
    </div>
  );
}
