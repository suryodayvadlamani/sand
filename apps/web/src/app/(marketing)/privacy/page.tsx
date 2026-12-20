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
    body: 'Your name and email, the profile you fill in, your practice answers and their feedback, your credit history, and your consent choices. We also keep security records such as sign-ins.',
  },
  {
    heading: 'How AI feedback works',
    body: 'When you submit an answer, we send the question, your answer and your profile to Anthropic, the company that runs the Claude model, which writes the feedback. We remove email addresses, phone numbers and web links first. Your name and account email are not sent. We ask for your consent before the first answer, and you can withdraw it in settings.',
  },
  {
    heading: 'What we record about AI calls',
    body: 'We log how long each call took, its size and its cost. The log does not contain your answer.',
  },
  {
    heading: 'Your choices',
    body: 'In settings you can download everything we hold about you, withdraw consent, or delete your account. Deleting removes your profile, answers, feedback and credit history. A record that a deletion took place is kept, without your name or email.',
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
