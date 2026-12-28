import type { Metadata } from 'next';
import { MyUsageReport } from '@/components/my-usage-report';

export const metadata: Metadata = { title: 'Your usage' };

export default function UsagePage() {
  return <MyUsageReport />;
}
