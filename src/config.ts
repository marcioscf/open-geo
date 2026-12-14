export interface MarkdownOptions {
  origin: string;
  routes: readonly string[];
  clientRoutes?: readonly string[];
  version?: string;
  ttlSeconds?: number;
  snapshotTtlSeconds?: number;
  maxHtmlBytes?: number;
  timeoutMs?: number;
}

export interface MarkdownStore {
  get(key: string, ttlSeconds: number): Promise<string | null>;
  set(key: string, markdown: string, ttlSeconds: number): Promise<void>;
}

export type OriginFetch = (request: Request) => Promise<Response>;

export const INTERNAL_PREFIX = '/geo-markdown-internal';
export const RENDER_PATH = INTERNAL_PREFIX + '/render';
export const CAPTURE_PATH = INTERNAL_PREFIX + '/capture';
export const SOURCE_PREFIX = '/geo-markdown';

export function isPathname(pathname: string): boolean {
  if (!pathname.startsWith('/') || /[\\?#\s\p{Cc}]|\/\/|%2f|%5c/iu.test(pathname)) return false;
  try {
    return !/[\\\p{Cc}]/u.test(decodeURIComponent(pathname)) &&
      new URL(pathname, 'https://example.invalid').pathname === pathname;
  } catch {
    return false;
  }
}

export function isReserved(pathname: string): boolean {
  return [INTERNAL_PREFIX, SOURCE_PREFIX, '/_next', '/api', '/.well-known'].some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + '/'),
  );
}

export function matchesRoutes(pathname: string, routes: readonly string[]): boolean {
  const asset = /\.(?:css|js|mjs|map|json|xml|txt|md|ico|png|jpe?g|gif|svg|webp|avif|pdf|woff2?|ttf|webmanifest)$/i;
  if (!isPathname(pathname) || isReserved(pathname) || asset.test(pathname)) return false;
  return routes.some((route) => {
    if (!route.endsWith('/**')) return pathname === route;
    const base = route.slice(0, -3);
    return pathname === base || pathname.startsWith(base + '/');
  });
}

function positiveInteger(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 1) throw new TypeError(label + ' must be a positive integer');
  return value;
}

export function normalizeOptions(options: MarkdownOptions) {
  const url = new URL(options.origin);
  if (!['http:', 'https:'].includes(url.protocol) || url.href !== url.origin + '/') {
    throw new TypeError('origin must be an HTTP(S) origin without credentials, path, query or fragment');
  }
  for (const route of [...options.routes, ...(options.clientRoutes ?? [])]) {
    const pathname = route.endsWith('/**') ? route.slice(0, -3) || '/' : route;
    if (!isPathname(pathname) || pathname.includes('*') || isReserved(pathname)) {
      throw new TypeError('Invalid public route: ' + route);
    }
  }
  return {
    routes: options.routes,
    clientRoutes: options.clientRoutes ?? [],
    origin: url.origin,
    version: options.version ?? '1',
    ttlSeconds: positiveInteger(options.ttlSeconds ?? 900, 'ttlSeconds'),
    snapshotTtlSeconds: positiveInteger(options.snapshotTtlSeconds ?? 604800, 'snapshotTtlSeconds'),
    maxHtmlBytes: positiveInteger(options.maxHtmlBytes ?? 2 * 1024 * 1024, 'maxHtmlBytes'),
    timeoutMs: positiveInteger(options.timeoutMs ?? 5000, 'timeoutMs'),
  };
}
