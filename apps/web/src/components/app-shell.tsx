'use client';

import { ApiError, errorMessage, needsOnboarding, useMe } from '@sanvad/api-client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { Logo } from '@/components/logo';
import { ThemeToggle } from '@/components/theme-toggle';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

const ONBOARDING = '/onboarding';
const LINKS: { href: string; label: string; also?: string }[] = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/roles', label: 'Roles' },
  { href: '/interviews', label: 'Interviews' },
  { href: '/practice', label: 'Practice', also: '/coaching' },
  { href: '/progress', label: 'Progress' },
  { href: '/journey', label: 'Journey' },
  { href: '/resumes', label: 'Resumes' },
  { href: '/settings', label: 'Settings' },
];

/**
 * Frame for signed-in pages. The redirects here are for convenience only; the
 * API checks every request itself.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const me = useMe();
  const signedOut = me.error instanceof ApiError && me.error.code === 'UNAUTHENTICATED';
  const mustOnboard =
    me.data !== undefined &&
    needsOnboarding(me.data) &&
    !['/settings', ONBOARDING].includes(pathname);

  useEffect(() => {
    if (signedOut) router.replace('/sign-in');
    else if (mustOnboard) router.replace(ONBOARDING);
  }, [mustOnboard, router, signedOut]);

  if (me.error && !me.data && !signedOut) {
    return (
      <main id="main" className="mx-auto max-w-md space-y-4 px-6 py-24">
        <Alert tone="error">{errorMessage(me.error)}</Alert>
        <Button onClick={() => void me.refetch()}>Try again</Button>
      </main>
    );
  }
  if (!me.data || mustOnboard) {
    return (
      <main id="main" aria-busy="true" className="px-6 py-24 text-center text-muted-foreground">
        Loading…
      </main>
    );
  }
  const links =
    me.data.role === 'admin' ? [...LINKS, { href: '/admin/usage', label: 'AI usage' }] : LINKS;
  return (
    <div className="min-h-dvh">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 sm:px-6">
          <Logo href="/dashboard" />
          <nav
            aria-label="Main"
            className="order-last -mx-2 flex w-full overflow-x-auto md:order-none md:mx-0 md:w-auto"
          >
            {links.map(({ href, label, also }) => {
              const current = [href, also].some((path) => path && pathname.startsWith(path));
              return (
                <Button
                  key={href}
                  asChild
                  variant="ghost"
                  size="sm"
                  className={current ? 'text-primary' : undefined}
                >
                  <Link href={href} aria-current={current ? 'page' : undefined}>
                    {label}
                  </Link>
                </Button>
              );
            })}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Link href="/usage" className="text-sm font-semibold tabular-nums hover:underline">
              {me.data.creditBalance} {me.data.creditBalance === 1 ? 'credit' : 'credits'}
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        {children}
      </main>
    </div>
  );
}
