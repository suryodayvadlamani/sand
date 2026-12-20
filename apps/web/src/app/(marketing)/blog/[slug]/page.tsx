import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { JsonLd } from '@/components/json-ld';
import { Button } from '@/components/ui/button';
import { findPost, formatDate } from '@/content/posts';
import { env } from '@/lib/env';
import { SITE } from '@/lib/site';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = findPost((await params).slug);
  if (!post) return {};
  const { title, description, published, updated, slug } = post;
  return {
    title,
    description,
    alternates: { canonical: `/blog/${slug}` },
    openGraph: {
      type: 'article',
      title,
      description,
      publishedTime: published,
      modifiedTime: updated,
    },
  };
}

export default async function PostPage({ params }: Props) {
  const post = findPost((await params).slug);
  if (!post) notFound();
  return (
    <article className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
      <JsonLd
        data={{
          '@type': 'BlogPosting',
          headline: post.title,
          description: post.description,
          datePublished: post.published,
          dateModified: post.updated,
          mainEntityOfPage: `${env.siteUrl}/blog/${post.slug}`,
          author: { '@type': 'Organization', name: SITE.name },
        }}
      />
      <Link href="/blog" className="text-sm font-semibold text-primary hover:underline">
        All articles
      </Link>
      <h1 className="mt-4 text-4xl font-extrabold">{post.title}</h1>
      <time dateTime={post.published} className="mt-3 block text-sm text-muted-foreground">
        {formatDate(post.published)}
      </time>
      <p className="mt-8 text-lg leading-relaxed">{post.intro}</p>
      {post.sections.map(({ heading, paragraphs }) => (
        <section key={heading}>
          <h2 className="mt-10 text-2xl font-bold">{heading}</h2>
          {paragraphs.map((paragraph) => (
            <p key={paragraph} className="mt-4 leading-relaxed">
              {paragraph}
            </p>
          ))}
        </section>
      ))}
      <div className="mt-12 border-t pt-8">
        <p className="text-lg font-semibold">Try it on a real question</p>
        <Button asChild className="mt-4">
          <Link href="/sign-in">Start practising</Link>
        </Button>
      </div>
    </article>
  );
}
