import type { MetadataRoute } from 'next';
import { env } from '@/lib/env';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/practice', '/history', '/settings', '/onboarding', '/admin'],
    },
    sitemap: `${env.siteUrl}/sitemap.xml`,
  };
}
