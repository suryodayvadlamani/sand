import type { Metadata } from 'next';
import { AiUsageReport } from '@/components/ai-usage-report';

export const metadata: Metadata = { title: 'AI usage' };

export default function AiUsagePage() {
  return <AiUsageReport />;
}
