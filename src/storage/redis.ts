import type { MarkdownStore } from '../config.js';

export interface RedisStoreOptions {
  url: string;
  token: string;
  prefix?: string;
  timeoutMs?: number;
}

export function createRedisStore({ url, token, prefix = 'geo-markdown', timeoutMs = 2000 }: RedisStoreOptions): MarkdownStore {
  const endpoint = new URL(url);
  if ((endpoint.protocol !== 'https:' && !(endpoint.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname))) || endpoint.username || endpoint.password) {
    throw new TypeError('The Redis REST URL must use HTTPS, or HTTP on localhost');
  }
  if (!token) throw new TypeError('A Redis REST token is required');

  async function command(arguments_: (string | number)[]) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(arguments_),
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      throw new Error('Redis REST request failed (' + response.status + ')');
    }
    const data = await response.json() as { result?: unknown; error?: unknown };
    if (data.error || !('result' in data)) throw new Error('Redis REST command failed');
    return data.result;
  }

  return {
    async get(key) {
      const result = await command(['GET', prefix + ':' + key]);
      if (result !== null && typeof result !== 'string') throw new Error('Redis returned a non-string Markdown value');
      return result;
    },
    async set(key, markdown, ttlSeconds) {
      const result = await command(['SET', prefix + ':' + key, markdown, 'EX', ttlSeconds]);
      if (result !== 'OK') throw new Error('Redis did not confirm the write');
    },
  };
}
