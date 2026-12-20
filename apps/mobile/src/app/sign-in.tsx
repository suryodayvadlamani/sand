import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@sanvad/api-client';
import { useState } from 'react';
import { View } from 'react-native';
import { Screen } from '@/components/screen';
import { StageGate } from '@/components/stage-gate';
import { Body, Button, Field, Notice, Title } from '@/components/ui';
import { authClient } from '@/lib/auth-client';

export default function SignInScreen() {
  return (
    <StageGate stage="signed_out">
      <SignIn />
    </StageGate>
  );
}

function SignIn() {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const attempt = async (
    action: () => Promise<{ error: unknown }>,
    onSuccess: () => void | Promise<void>,
  ): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const result = await action();
      if (result.error)
        setError(
          step === 'email'
            ? 'We could not send a code. Check the address, or wait a few minutes.'
            : 'That code did not work. Check it, or ask for a new one.',
        );
      else await onSuccess();
    } catch {
      setError('We could not reach Sanvad. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };
  const sendCode = () =>
    attempt(
      () => authClient.emailOtp.sendVerificationOtp({ email: email.trim(), type: 'sign-in' }),
      () => setStep('code'),
    );
  const signIn = () =>
    attempt(
      () => authClient.signIn.emailOtp({ email: email.trim(), otp: code }),
      () => queryClient.resetQueries({ queryKey: queryKeys.me }),
    );

  return (
    <Screen>
      <View className="gap-2 pt-12">
        <Title>Sign in or create an account</Title>
        <Body muted>We email you a code. There is no password to remember.</Body>
      </View>
      {error && <Notice tone="error">{error}</Notice>}
      {step === 'email' ? (
        <>
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
          />
          <Button
            title="Email me a code"
            disabled={busy || !email.includes('@')}
            onPress={() => void sendCode()}
          />
        </>
      ) : (
        <>
          <Field
            label="Six-digit code"
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            maxLength={6}
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            autoFocus
          />
          <Body muted>Sent to {email.trim()}. It works for 5 minutes.</Body>
          <Button
            title="Sign in"
            disabled={busy || code.length !== 6}
            onPress={() => void signIn()}
          />
          <Button
            title="Send a new code"
            variant="ghost"
            disabled={busy}
            onPress={() => void sendCode()}
          />
          <Button title="Use another email" variant="ghost" onPress={() => setStep('email')} />
        </>
      )}
    </Screen>
  );
}
