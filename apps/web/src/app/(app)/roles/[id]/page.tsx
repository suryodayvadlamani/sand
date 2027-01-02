import type { Metadata } from 'next';
import { RoleDetail } from '@/components/roles/role-detail';

export const metadata: Metadata = { title: 'Prep plan' };

export default async function RolePage({ params }: { params: Promise<{ id: string }> }) {
  return <RoleDetail id={(await params).id} />;
}
