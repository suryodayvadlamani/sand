'use client';

import { errorMessage, hasAiConsent, useMe, useRecordConsent } from '@sanvad/api-client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ProfileForm } from '@/components/profile-form';
import { Alert } from '@/components/ui/alert';

export function Onboarding() {
  const router = useRouter();
  const { data: me } = useMe();
  const consent = useRecordConsent();
  const [agreed, setAgreed] = useState(false);
  if (!me) return null;

  const finish = async (): Promise<void> => {
    if (!hasAiConsent(me)) await consent.mutateAsync({ purpose: 'ai_processing', granted: true });
    router.replace('/practice');
  };
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-2xl font-bold">What are you preparing for?</h1>
      <p className="mt-2 mb-8 text-muted-foreground">
        Feedback is judged against your role and level. You can change this later.
      </p>
      <ProfileForm
        profile={me.profile}
        submitLabel="Start practising"
        canSubmit={agreed}
        onSaved={finish}
      >
        <label className="flex items-start gap-3 rounded-md border bg-card p-4">
          <input
            type="checkbox"
            className="mt-1 size-4 accent-primary"
            checked={agreed}
            onChange={(event) => setAgreed(event.target.checked)}
          />
          <span className="text-sm">
            I agree to Sanvad sending my answers and profile to Anthropic to write feedback, as the{' '}
            <Link href="/privacy" target="_blank" className="text-primary underline">
              privacy notice
            </Link>{' '}
            describes. I can withdraw this in settings.
          </span>
        </label>
        {consent.error && <Alert tone="error">{errorMessage(consent.error)}</Alert>}
      </ProfileForm>
    </div>
  );
}
