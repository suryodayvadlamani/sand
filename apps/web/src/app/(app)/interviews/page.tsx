import type { Metadata } from 'next';
import { InterviewsHome } from '@/components/interviews/interviews-home';

export const metadata: Metadata = { title: 'Interviews' };

export default async function InterviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string | string[] }>;
}) {
  const { role } = await searchParams;
  return <InterviewsHome roleId={typeof role === 'string' ? role : undefined} />;
}
