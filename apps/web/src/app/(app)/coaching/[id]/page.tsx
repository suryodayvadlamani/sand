import type { Metadata } from 'next';
import { CoachingScreen } from '@/components/coaching/coaching-screen';

export const metadata: Metadata = { title: 'Coached practice' };

export default async function CoachingSessionPage({ params }: { params: Promise<{ id: string }> }) {
  return <CoachingScreen id={(await params).id} />;
}
