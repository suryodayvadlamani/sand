import type { Metadata } from 'next';
import { AiUsageReport } from '@/components/ai-usage-report';
import { AiUserUsageReport } from '@/components/ai-user-usage-report';

export const metadata: Metadata = { title: 'AI usage' };

export default function AiUsagePage() {
  return (
    <>
      <AiUsageReport />
      <AiUserUsageReport />
    </>
  );
}
