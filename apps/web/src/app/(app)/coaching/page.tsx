import type { Metadata } from 'next';
import { CoachingHome } from '@/components/coaching/coaching-home';

export const metadata: Metadata = { title: 'Coached practice' };

export default async function CoachingPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string | string[]; topic?: string | string[] }>;
}) {
  const { role, topic } = await searchParams;
  return (
    <CoachingHome
      roleId={typeof role === 'string' ? role : undefined}
      topic={typeof topic === 'string' ? topic : undefined}
    />
  );
}
