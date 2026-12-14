import { normalizeOptions, CAPTURE_PATH, INTERNAL_PREFIX } from './config.js';
import type { MarkdownOptions, OriginFetch } from './config.js';
import { createMarkdownService } from './core.js';
import type { MarkdownRuntime } from './core.js';
import { plain, withVary } from './http.js';
import { classifyRequest } from './policy.js';

export function createCloudflareMarkdownHandler(
  options: MarkdownOptions,
  runtime: MarkdownRuntime & { fetchOrigin: OriginFetch },
) {
  const config = normalizeOptions(options);
  const service = createMarkdownService(config, runtime);

  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    const { pathname } = url;
    if (url.origin !== config.origin) return plain(421, 'The request origin does not match the configured site.', request.method);
    if (pathname === CAPTURE_PATH) return service.capture(request);
    if (pathname === INTERNAL_PREFIX || pathname.startsWith(INTERNAL_PREFIX + '/')) {
      return plain(404, 'Not found.', request.method);
    }
    const decision = classifyRequest(request, config, pathname);
    if (decision === 'markdown') return service.serve(request, pathname);
    if (decision === 'unacceptable') return plain(406, 'Available formats: text/html, text/markdown.', request.method);

    const response = await runtime.fetchOrigin(request);
    return decision === 'html' ? withVary(response) : response;
  };
}
