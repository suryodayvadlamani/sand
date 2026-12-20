import type { Metadata } from 'next';
import { AttemptDetail } from '@/components/attempt-detail';

export const metadata: Metadata = { title: 'Answer' };

export default async function AttemptPage({ params }: { params: Promise<{ id: string }> }) {
  return <AttemptDetail id={(await params).id} />;
}
