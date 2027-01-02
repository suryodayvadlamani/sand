import type { MetadataRoute } from 'next';
import { env } from '@/lib/env';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/dashboard',
        '/progress',
        '/journey',
        '/practice',
        '/roles',
        '/coaching',
        '/interviews',
        '/resumes',
        '/history',
        '/settings',
        '/onboarding',
        '/admin',
      ],
    },
    sitemap: `${env.siteUrl}/sitemap.xml`,
  };
}
