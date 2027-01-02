import type { Metadata } from 'next';
import { CONSENT_VERSION } from '@sanvad/contracts';
import { formatDate } from '@/content/posts';
import { env } from '@/lib/env';

export const metadata: Metadata = {
  title: 'Privacy notice',
  description: 'What Sanvad stores, who processes it, and how to download or delete it.',
  alternates: { canonical: '/privacy' },
};

const SECTIONS = [
  {
    heading: 'What we store',
    body: 'Your name and email, the profile you fill in, the text of resumes and job descriptions you add, your prep plans and tailored resumes, your practice answers and sessions, mock interviews and their feedback, your credit history, and your consent choices. We also keep security records such as sign-ins.',
  },
  {
    heading: 'How AI feedback works',
    body: 'When you submit an answer, we send the question, your answer and your profile to Anthropic, the company that runs the Claude model, which writes the feedback. We remove email addresses, phone numbers and web links first. Your name and account email are not sent. We ask for your consent before the first answer, and you can withdraw it in settings.',
  },
  {
    heading: 'How resumes and prep plans work',
    body: 'A resume file is read on your device and never uploaded. Its text is saved in your resume library. When you fill in your profile from a resume, or add a role, we send the resume text, or your profile and the job description, to Anthropic. When you tailor a resume to a role, we send the resume text and the job description, and save the new version. We remove email addresses, phone numbers and web links first, but your name and address may still appear in resume text. Remove them from the resume if you would rather not send them.',
  },
  {
    heading: 'How mock interviews and coached practice work',
    body: 'When you start a mock interview, we send your profile and the job description to Anthropic to write the questions. We send each answer to choose a follow-up, and your answers and profile again at the end to write your report. We remove email addresses, phone numbers and web links first. Coached practice works the same way, except that each answer is assessed as soon as you send it. You can delete an interview or a practice session at any time.',
  },
  {
    heading: 'What we record about AI calls',
    body: 'We log how long each call took, its size and its cost. The log does not contain your answers, resumes or job descriptions.',
  },
  {
    heading: 'Your choices',
    body: 'In settings you can download everything we hold about you, withdraw consent, or delete your account. Deleting removes your profile, resumes, tailored versions, prep plans, interviews, answers, feedback and credit history. A record that a deletion took place is kept, without your name or email.',
  },
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
      <h1 className="text-4xl font-extrabold">Privacy notice</h1>
      <p className="mt-3 text-sm text-muted-foreground">Version of {formatDate(CONSENT_VERSION)}</p>
      {SECTIONS.map(({ heading, body }) => (
        <section key={heading}>
          <h2 className="mt-10 text-2xl font-bold">{heading}</h2>
          <p className="mt-3 leading-relaxed">{body}</p>
        </section>
      ))}
      {env.supportEmail && (
        <section>
          <h2 className="mt-10 text-2xl font-bold">Contact</h2>
          <p className="mt-3">
            Questions or complaints:{' '}
            <a className="text-primary underline" href={`mailto:${env.supportEmail}`}>
              {env.supportEmail}
            </a>
          </p>
        </section>
      )}
    </div>
  );
}
