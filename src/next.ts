import { NextResponse } from 'next/server.js';
import type { NextRequest } from 'next/server.js';
import { INTERNAL_PREFIX, CAPTURE_PATH, RENDER_PATH, normalizeOptions, isPathname } from './config.js';
import type { MarkdownOptions } from './config.js';
import { createMarkdownService } from './core.js';
import type { MarkdownRuntime } from './core.js';
import { HTML, originResponse, plain } from './http.js';
import { classifyRequest } from './policy.js';

const originHeader = 'x-geo-markdown-origin';
const renderHeader = 'x-geo-markdown-render';

export function createNextMarkdownProxy(options: MarkdownOptions) {
  const config = normalizeOptions(options);
  return async (request: NextRequest): Promise<Response> => {
    const { pathname } = request.nextUrl;
    if (pathname === CAPTURE_PATH) return NextResponse.next();
    if (pathname === RENDER_PATH && isPathname(request.headers.get(renderHeader) ?? '')) return NextResponse.next();
    if (pathname === INTERNAL_PREFIX || pathname.startsWith(INTERNAL_PREFIX + '/')) {
      return plain(404, 'Not found.', request.method);
    }
    if (request.headers.get(originHeader) === '1' && request.headers.get('accept') === HTML) {
      return NextResponse.next();
    }
    const decision = classifyRequest(request, config, pathname);
    if (decision === 'unacceptable') return plain(406, 'Available formats: text/html, text/markdown.', request.method);
    if (decision === 'markdown') {
      const target = new URL(RENDER_PATH, config.origin);
      const headers = new Headers(request.headers);
      headers.set(renderHeader, pathname);
      return NextResponse.rewrite(target, { request: { headers } });
    }
    if (decision !== 'html') return NextResponse.next();

    // App Router pages replace Vary during rendering. Merge Accept after receiving the rendered HTML.
    const headers = new Headers(request.headers);
    for (const name of ['host', 'connection', 'transfer-encoding', 'content-length', 'accept-encoding']) headers.delete(name);
    headers.set('Accept', HTML);
    headers.set(originHeader, '1');
    try {
      const response = await fetch(new URL(pathname, config.origin), {
        method: request.method, headers, cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(config.timeoutMs),
      });
      return originResponse(response, request.method);
    } catch {
      const response = NextResponse.next();
      response.headers.set('Cache-Control', 'no-store');
      return response;
    }
  };
}

export function createNextMarkdownRoute(options: MarkdownOptions, runtime: MarkdownRuntime) {
  const service = createMarkdownService(options, {
    ...runtime,
    fetchOrigin(request) {
      const headers = new Headers(request.headers);
      if (headers.get('accept') === HTML) headers.set(originHeader, '1');
      return (runtime.fetchOrigin ?? fetch)(new Request(request, { headers }));
    },
  });
  const render = (request: Request) => {
    const pathname = request.headers.get(renderHeader);
    if (!pathname || !isPathname(pathname)) return plain(404, 'Not found.', request.method);
    return service.serve(request, pathname);
  };
  return { GET: render, HEAD: render, POST: service.capture };
}
