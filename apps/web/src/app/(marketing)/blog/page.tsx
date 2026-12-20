import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate, POSTS } from '@/content/posts';

export const metadata: Metadata = {
  title: 'Blog',
  description:
    'Practical advice on preparing for interviews: structuring answers, showing results and planning your practice.',
  alternates: { canonical: '/blog' },
};

export default function BlogPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <h1 className="text-4xl font-extrabold">Interview practice, explained</h1>
      <ul className="mt-10 divide-y border-y">
        {POSTS.map((post) => (
          <li key={post.slug} className="py-6">
            <h2 className="text-xl font-semibold">
              <Link href={`/blog/${post.slug}`} className="hover:text-primary hover:underline">
                {post.title}
              </Link>
            </h2>
            <p className="mt-2 text-muted-foreground">{post.description}</p>
            <time dateTime={post.published} className="mt-2 block text-sm text-muted-foreground">
              {formatDate(post.published)}
            </time>
          </li>
        ))}
      </ul>
    </div>
  );
}
