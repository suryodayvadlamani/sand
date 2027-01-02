import type { Metadata } from 'next';
import { JourneyScreen } from '@/components/progress/journey-screen';

export const metadata: Metadata = { title: 'Journey' };

export default function JourneyPage() {
  return <JourneyScreen />;
}
