import type { Metadata } from 'next';
import { NewRole } from '@/components/roles/new-role';

export const metadata: Metadata = { title: 'Add a role' };

export default function NewRolePage() {
  return <NewRole />;
}
