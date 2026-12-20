import type { Metadata } from 'next';
import { HistoryList } from '@/components/history-list';

export const metadata: Metadata = { title: 'History' };

export default function HistoryPage() {
  return (
    <>
      <h1 className="text-2xl font-bold">Your answers</h1>
      <HistoryList />
    </>
  );
}
