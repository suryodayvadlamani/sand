import type { MetadataRoute } from 'next';
import { POSTS } from '@/content/posts';
import { env } from '@/lib/env';

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ['', '/pricing', '/blog', '/privacy'].map((path) => ({
    url: `${env.siteUrl}${path}`,
  }));
  const posts = POSTS.map(({ slug, updated }) => ({
    url: `${env.siteUrl}/blog/${slug}`,
    lastModified: updated,
  }));
  return [...pages, ...posts];
}
