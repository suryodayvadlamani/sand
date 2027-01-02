import type { Metadata } from 'next';
import { ProgressScreen } from '@/components/progress/progress-screen';

export const metadata: Metadata = { title: 'Progress' };

export default async function ProgressPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string | string[] }>;
}) {
  const { role } = await searchParams;
  return <ProgressScreen roleId={typeof role === 'string' ? role : undefined} />;
}
