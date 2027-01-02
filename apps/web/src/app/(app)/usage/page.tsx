import type { Metadata } from 'next';
import { CreditsReport } from '@/components/credits-report';
import { MyUsageReport } from '@/components/my-usage-report';

export const metadata: Metadata = { title: 'Your credits' };

export default function UsagePage() {
  return (
    <>
      <CreditsReport />
      <MyUsageReport />
    </>
  );
}
