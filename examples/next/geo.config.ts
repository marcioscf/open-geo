import type { MarkdownOptions } from 'geo-markdown';

export const options = {
  origin: process.env.GEO_ORIGIN ?? 'http://localhost:3000',
  routes: ['/', '/docs/**'],
  clientRoutes: ['/docs/client'],
  version: process.env.GEO_CACHE_VERSION ?? '1',
} satisfies MarkdownOptions;
