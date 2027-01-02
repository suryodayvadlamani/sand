import type { Metadata } from 'next';
import { ResumeLibrary } from '@/components/resume-library';

export const metadata: Metadata = { title: 'Resumes' };

export default function ResumesPage() {
  return <ResumeLibrary />;
}
