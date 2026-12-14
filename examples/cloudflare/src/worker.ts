import { createCloudflareMarkdownHandler } from 'geo-markdown/cloudflare';
import { createRedisStore } from 'geo-markdown/storage/redis';

interface Env {
  NEXT_APP: { fetch(request: Request): Promise<Response> };
  GEO_ORIGIN: string;
  GEO_CACHE_VERSION?: string;
  GEO_CAPTURE_SECRET?: string;
  UPSTASH_REDIS_REST_URL: string;
  UPSTASH_REDIS_REST_TOKEN: string;
}

export default {
  fetch(request: Request, env: Env) {
    const handler = createCloudflareMarkdownHandler({
      origin: env.GEO_ORIGIN,
      version: env.GEO_CACHE_VERSION,
      routes: ['/', '/docs/**'],
      clientRoutes: ['/docs/client'],
    }, {
      store: createRedisStore({ url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN }),
      fetchOrigin: (input) => env.NEXT_APP.fetch(input),
      captureSecret: env.GEO_CAPTURE_SECRET,
      onError: (error) => console.error('geo-markdown:', error),
    });
    return handler(request);
  },
};
