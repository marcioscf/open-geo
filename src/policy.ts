import { matchesRoutes } from './config.js';
import type { MarkdownOptions } from './config.js';
import { isPageRequest, negotiate } from './http.js';

export function classifyRequest(request: Request, options: MarkdownOptions, pathname: string) {
  if (!isPageRequest(request) || !matchesRoutes(pathname, options.routes)) return 'pass';
  if (new URL(request.url).search || request.headers.has('cookie') || request.headers.has('authorization')) return 'pass';
  return negotiate(request.headers).type ?? 'unacceptable';
}
