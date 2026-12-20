import type { Metadata } from 'next';
import Link from 'next/link';
import { Logo } from '@/components/logo';
import { SignInForm } from '@/components/sign-in-form';

export const metadata: Metadata = { title: 'Sign in', robots: { index: false } };

export default function SignInPage() {
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6 py-12">
      <Logo />
      <h1 className="mt-8 text-2xl font-bold">Sign in or create an account</h1>
      <p className="mt-2 text-muted-foreground">
        We email you a code. There is no password to remember.
      </p>
      <SignInForm />
      <p className="mt-8 text-sm text-muted-foreground">
        Read how we handle your data in the{' '}
        <Link href="/privacy" className="text-primary underline">
          privacy notice
        </Link>
        .
      </p>
    </main>
  );
}
