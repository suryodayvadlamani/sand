import {
  errorMessage,
  hasAiConsent,
  queryKeys,
  useApi,
  useMe,
  useRecordConsent,
} from '@sanvad/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ProfileForm } from '@/components/profile-form';
import { Screen } from '@/components/screen';
import { Body, Button, Card, Field, Notice, Title } from '@/components/ui';
import { authClient } from '@/lib/auth-client';

export default function Settings() {
  const { client, drafts } = useApi();
  const queryClient = useQueryClient();
  const { data: me } = useMe();
  const consent = useRecordConsent();
  const [confirmEmail, setConfirmEmail] = useState('');

  /** Clears everything personal from the phone, then lets the root layout show sign-in. */
  const leave = async (): Promise<void> => {
    await authClient.signOut().catch(() => undefined);
    await drafts.clear();
    queryClient.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== queryKeys.me[0] });
    await queryClient.resetQueries({ queryKey: queryKeys.me });
  };
  const remove = useMutation({
    mutationFn: () => client.deleteAccount({ confirmEmail: confirmEmail.trim() }),
    onSuccess: leave,
  });
  if (!me) return null;

  const consented = hasAiConsent(me);
  const error = consent.error ?? remove.error;
  return (
    <Screen>
      <Title>Settings</Title>
      <Card>
        <ProfileForm profile={me.profile} submitLabel="Save profile" />
      </Card>
      <Card>
        <Body>You have {me.creditBalance} credits. One credit is one evaluated answer.</Body>
        <Body muted className="text-sm">
          Signed in as {me.email}
        </Body>
        <Button title="Sign out" variant="outline" onPress={() => void leave()} />
      </Card>
      <Card>
        <Body>
          Withdrawing consent stops new feedback and keeps your history. To download your data, use
          the website.
        </Body>
        {error && <Notice tone="error">{errorMessage(error)}</Notice>}
        <Button
          title={consented ? 'Withdraw consent' : 'Allow AI feedback'}
          variant="outline"
          disabled={consent.isPending}
          onPress={() => consent.mutate({ purpose: 'ai_processing', granted: !consented })}
        />
        <Field
          label={`Type ${me.email} to delete your account`}
          value={confirmEmail}
          onChangeText={setConfirmEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
        />
        <Button
          title="Delete my account"
          variant="destructive"
          disabled={
            confirmEmail.trim().toLowerCase() !== me.email.toLowerCase() || remove.isPending
          }
          onPress={() => remove.mutate()}
        />
      </Card>
    </Screen>
  );
}
