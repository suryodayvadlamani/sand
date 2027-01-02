'use client';

import { KeyRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type SubmitEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/field';
import { authClient, authErrorMessage } from '@/lib/auth-client';
import { env } from '@/lib/env';

const AFTER_SIGN_IN = '/dashboard';

export function SignInForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Runs one sign-in call. Better Auth reports failures in `error` instead of throwing. */
  const attempt = async (
    action: () => Promise<{ error?: unknown }>,
    onSuccess: () => void,
  ): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const result = await action();
      if (result.error) setError(authErrorMessage(result.error));
      else onSuccess();
    } catch {
      setError('We could not reach Sanvad. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };
  const enter = () => router.push(AFTER_SIGN_IN);

  const sendCode = () =>
    attempt(
      () => authClient.emailOtp.sendVerificationOtp({ email, type: 'sign-in' }),
      () => setStep('code'),
    );

  const submit = (event: SubmitEvent): void => {
    event.preventDefault();
    if (step === 'email') void sendCode();
    else void attempt(() => authClient.signIn.emailOtp({ email, otp: code }), enter);
  };

  return (
    <div className="mt-8 space-y-4">
      {error && <Alert tone="error">{error}</Alert>}
      <form onSubmit={submit} className="space-y-4">
        {step === 'email' ? (
          <div>
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
        ) : (
          <div>
            <Label htmlFor="code">Six-digit code</Label>
            <Input
              id="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              required
              autoFocus
              className="text-lg tracking-widest tabular-nums"
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
            <p className="mt-2 text-sm text-muted-foreground">
              Sent to {email}. It works for 5 minutes.
            </p>
          </div>
        )}
        <Button type="submit" className="w-full" disabled={busy}>
          {step === 'email' ? 'Email me a code' : 'Sign in'}
        </Button>
      </form>
      {step === 'code' ? (
        <div className="flex justify-between">
          <Button variant="link" size="sm" className="px-0" onClick={() => setStep('email')}>
            Use another email
          </Button>
          <Button
            variant="link"
            size="sm"
            className="px-0"
            disabled={busy}
            onClick={() => void sendCode()}
          >
            Send a new code
          </Button>
        </div>
      ) : (
        <div className="space-y-3 border-t pt-4">
          {env.googleSignIn && (
            <Button
              variant="outline"
              className="w-full"
              disabled={busy}
              onClick={() =>
                void attempt(
                  () =>
                    authClient.signIn.social({
                      provider: 'google',
                      callbackURL: `${env.siteUrl}${AFTER_SIGN_IN}`,
                    }),
                  () => undefined,
                )
              }
            >
              Continue with Google
            </Button>
          )}
          <Button
            variant="outline"
            className="w-full"
            disabled={busy}
            onClick={() => void attempt(() => authClient.signIn.passkey(), enter)}
          >
            <KeyRound aria-hidden /> Use a passkey
          </Button>
        </div>
      )}
    </div>
  );
}
