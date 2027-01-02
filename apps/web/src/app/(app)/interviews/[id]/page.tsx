import type { Metadata } from 'next';
import { InterviewScreen } from '@/components/interviews/interview-screen';

export const metadata: Metadata = { title: 'Mock interview' };

export default async function InterviewPage({ params }: { params: Promise<{ id: string }> }) {
  return <InterviewScreen id={(await params).id} />;
}
