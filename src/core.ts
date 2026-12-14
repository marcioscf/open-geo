import { matchesRoutes, normalizeOptions, SOURCE_PREFIX } from './config.js';
import type { MarkdownOptions, MarkdownStore, OriginFetch } from './config.js';
import { htmlToMarkdown } from './convert.js';
import { verifyCaptureGrant } from './grant.js';
import {
  BodyTooLarge, HTML, MARKDOWN, markdownResponse, mediaType, negotiate, originResponse, plain, readBody,
} from './http.js';
import { classifyRequest } from './policy.js';

export interface MarkdownRuntime {
  store: MarkdownStore;
  fetchOrigin?: OriginFetch;
  captureSecret?: string;
  onError?: (error: unknown) => void;
}

function discard(response: Response) {
  void response.body?.cancel().catch(() => {});
}

function authoredPath(pathname: string) {
  const directory = pathname === '/' ? '' : pathname.replace(/\/$/, '');
  return SOURCE_PREFIX + directory + '/index.md';
}

function canConvert(headers: Headers) {
  const varies = headers.get('vary')?.split(',').map((name) => name.trim().toLowerCase()) ?? [];
  return !headers.has('set-cookie') && !varies.some((name) => ['*', 'cookie', 'authorization'].includes(name));
}

function canStore(headers: Headers) {
  return !/(?:^|,)\s*(?:private|no-store|no-cache)\b/i.test(headers.get('cache-control') ?? '');
}

export function createMarkdownService(options: MarkdownOptions, runtime: MarkdownRuntime) {
  const config = normalizeOptions(options);
  const fetchOrigin = runtime.fetchOrigin ?? fetch;
  const report = runtime.onError ?? (() => {});
  const writes = new Map<string, Promise<void>>();

  function key(pathname: string, snapshot: boolean) {
    return JSON.stringify([config.origin, config.version, snapshot ? 'client' : 'server', pathname]);
  }

  function originRequest(pathname: string, accept: string, method = 'GET') {
    return fetchOrigin(new Request(new URL(pathname, config.origin), {
      method,
      headers: { Accept: accept },
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(config.timeoutMs),
    }));
  }

  async function authored(pathname: string, method: string) {
    try {
      const response = await originRequest(authoredPath(pathname), MARKDOWN + ', text/plain', method);
      const type = mediaType(response.headers);
      if (response.status === 200 && (type === MARKDOWN || type === 'text/plain') && canConvert(response.headers)) {
        return markdownResponse(response.body, method);
      }
      discard(response);
    } catch (error) {
      report(error);
    }
    return null;
  }

  async function cached(cacheKey: string, ttlSeconds: number) {
    try {
      return await runtime.store.get(cacheKey, ttlSeconds);
    } catch (error) {
      report(error);
      return null;
    }
  }

  function save(cacheKey: string, markdown: string, ttlSeconds: number) {
    const previous = writes.get(cacheKey) ?? Promise.resolve();
    const pending = previous.catch(() => {}).then(() => runtime.store.set(cacheKey, markdown, ttlSeconds));
    writes.set(cacheKey, pending);
    return pending.finally(() => {
      if (writes.get(cacheKey) === pending) writes.delete(cacheKey);
    });
  }

  async function fallback(request: Request, pathname: string, snapshotMissing = false) {
    if (negotiate(request.headers).acceptsHtml) {
      try {
        return originResponse(await originRequest(pathname, HTML, request.method), request.method, true);
      } catch (error) {
        report(error);
      }
    }
    return snapshotMissing
      ? plain(503, 'The rendered Markdown snapshot is not available yet.', request.method)
      : plain(502, 'The HTML could not be converted to Markdown.', request.method);
  }

  async function serve(request: Request, pathname: string): Promise<Response> {
    if (!matchesRoutes(pathname, config.routes)) return plain(404, 'Not found.', request.method);
    const publicUrl = new URL(pathname, config.origin);
    const representation = new Request(publicUrl, { method: request.method, headers: request.headers });
    if (classifyRequest(representation, config, pathname) !== 'markdown') {
      return plain(404, 'Not found.', request.method);
    }
    const source = await authored(pathname, request.method);
    if (source) return source;

    const snapshot = matchesRoutes(pathname, config.clientRoutes);
    const cacheKey = key(pathname, snapshot);
    const ttlSeconds = snapshot ? config.snapshotTtlSeconds : config.ttlSeconds;
    const saved = await cached(cacheKey, ttlSeconds);
    if (saved) return markdownResponse(saved, request.method);
    if (snapshot) return fallback(request, pathname, true);

    try {
      const response = await originRequest(pathname, HTML);
      if (response.status !== 200) return originResponse(response, request.method, true);
      if (mediaType(response.headers) !== HTML || !canConvert(response.headers)) {
        if (negotiate(request.headers).acceptsHtml) return originResponse(response, request.method, true);
        discard(response);
        return plain(502, 'The origin did not return convertible HTML.', request.method);
      }
      const html = await readBody(response, config.maxHtmlBytes);
      const markdown = htmlToMarkdown(html, publicUrl.href);
      if (!markdown) return fallback(request, pathname);
      if (canStore(response.headers)) {
        try {
          await save(cacheKey, markdown, ttlSeconds);
        } catch (error) {
          report(error);
        }
      }
      return markdownResponse(markdown, request.method);
    } catch (error) {
      report(error);
      return fallback(request, pathname);
    }
  }

  async function capture(request: Request): Promise<Response> {
    if (request.method !== 'POST') return plain(405, 'Use POST to submit a capture.', request.method);
    const pathname = new URL(request.url).searchParams.get('path') ?? '';
    if (!runtime.captureSecret || !matchesRoutes(pathname, config.routes) || !matchesRoutes(pathname, config.clientRoutes)) {
      return plain(404, 'Not found.');
    }
    const page = new URL(pathname, config.origin);
    if (!await verifyCaptureGrant(request, runtime.captureSecret, page)) return plain(403, 'Invalid capture authorization.');
    if (mediaType(request.headers) !== HTML) return plain(415, 'Send the rendered page as text/html.');

    try {
      const html = await readBody(request, config.maxHtmlBytes);
      const markdown = htmlToMarkdown(html, page.href);
      if (!markdown) return plain(422, 'The capture has no convertible content.');
      await save(key(pathname, true), markdown, config.snapshotTtlSeconds);
      return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
      if (error instanceof BodyTooLarge) return plain(413, 'The capture exceeds the configured limit.');
      report(error);
      return plain(503, 'The capture could not be saved.');
    }
  }

  return { serve, capture };
}
