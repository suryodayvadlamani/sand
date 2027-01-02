'use client';

import { errorMessage, hasAiConsent, useApi, useMe, useRecordConsent } from '@sanvad/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { ProfileEditor } from '@/components/profile-editor';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/field';
import { authClient, authErrorMessage } from '@/lib/auth-client';

export function Settings() {
  const { data: me } = useMe();
  if (!me) return null;
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Settings</h1>
      <Card>
        <CardTitle className="mb-5">Profile</CardTitle>
        <ProfileEditor profile={me.profile} submitLabel="Save profile" canRead={hasAiConsent(me)} />
      </Card>
      <CreditsCard balance={me.creditBalance} />
      <SecurityCard email={me.email} />
      <PrivacyCard email={me.email} consented={hasAiConsent(me)} />
    </div>
  );
}

function CreditsCard({ balance }: { balance: number }) {
  return (
    <Card>
      <CardTitle>Credits</CardTitle>
      <CardDescription>You have {balance}. One credit is one evaluated answer.</CardDescription>
      <Button asChild variant="outline" className="mt-4">
        <Link href="/usage">See your credit activity</Link>
      </Button>
    </Card>
  );
}

function useSignOut() {
  const { drafts } = useApi();
  const queryClient = useQueryClient();
  return async (): Promise<void> => {
    await authClient.signOut();
    // Nothing personal stays behind on a shared computer.
    await drafts.clear();
    queryClient.clear();
    window.location.assign('/');
  };
}

function SecurityCard({ email }: { email: string }) {
  const signOut = useSignOut();
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const addPasskey = async (): Promise<void> => {
    const result = await authClient.passkey.addPasskey();
    setMessage(
      result.error
        ? { tone: 'error', text: authErrorMessage(result.error) }
        : { tone: 'info', text: 'Passkey added. You can use it next time you sign in.' },
    );
  };
  return (
    <Card>
      <CardTitle>Sign-in</CardTitle>
      <CardDescription>
        Signed in as {email}. A passkey lets you use your fingerprint, face or screen lock instead
        of a code.
      </CardDescription>
      {message && (
        <Alert tone={message.tone} className="mt-4">
          {message.text}
        </Alert>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => void addPasskey()}>
          Add a passkey
        </Button>
        <Button variant="outline" onClick={() => void signOut()}>
          Sign out
        </Button>
      </div>
    </Card>
  );
}

function PrivacyCard({ email, consented }: { email: string; consented: boolean }) {
  const { client, drafts } = useApi();
  const consent = useRecordConsent();
  const [confirmEmail, setConfirmEmail] = useState('');
  const download = useMutation({
    mutationFn: client.exportData,
    onSuccess: (data) => {
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
      );
      const link = Object.assign(document.createElement('a'), {
        href: url,
        download: 'sanvad-data.json',
      });
      link.click();
      URL.revokeObjectURL(url);
    },
  });
  const remove = useMutation({
    mutationFn: () => client.deleteAccount({ confirmEmail }),
    onSuccess: async () => {
      await drafts.clear();
      window.location.assign('/');
    },
  });
  const error = consent.error ?? download.error ?? remove.error;
  return (
    <Card className="space-y-6">
      <div>
        <CardTitle>Your data</CardTitle>
        <CardDescription>
          {consented
            ? 'You allow AI feedback and prep plans. Withdrawing stops new ones and keeps your history.'
            : 'AI is off, so new answers, resumes and roles cannot be read.'}
        </CardDescription>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={consent.isPending}
            onClick={() => consent.mutate({ purpose: 'ai_processing', granted: !consented })}
          >
            {consented ? 'Withdraw consent' : 'Allow AI feedback'}
          </Button>
          <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate()}>
            Download my data
          </Button>
        </div>
      </div>
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      <form
        className="border-t pt-6"
        onSubmit={(event) => {
          event.preventDefault();
          remove.mutate();
        }}
      >
        <h3 className="font-semibold">Delete account</h3>
        <p className="mt-1 mb-4 text-sm text-muted-foreground">
          This permanently removes your profile, resumes, prep plans, answers, feedback and credits.
          It cannot be undone.
        </p>
        <Label htmlFor="confirmEmail">Type {email} to confirm</Label>
        <div className="flex flex-wrap gap-2">
          <Input
            id="confirmEmail"
            type="email"
            autoComplete="off"
            className="max-w-xs"
            value={confirmEmail}
            onChange={(event) => setConfirmEmail(event.target.value)}
          />
          <Button
            type="submit"
            variant="destructive"
            className="h-11"
            disabled={confirmEmail.toLowerCase() !== email.toLowerCase() || remove.isPending}
          >
            Delete my account
          </Button>
        </div>
      </form>
    </Card>
  );
}
