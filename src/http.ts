import Negotiator from 'negotiator';

export const HTML = 'text/html';
export const MARKDOWN = 'text/markdown';
const HTML_UTF8 = HTML + '; charset=utf-8';
const MARKDOWN_UTF8 = MARKDOWN + '; charset=utf-8';

export function negotiate(headers: Headers) {
  const accept = headers.get('accept');
  const negotiator = new Negotiator({ headers: { accept: accept ?? undefined } });
  const [preferred] = negotiator.mediaTypes([HTML_UTF8, MARKDOWN_UTF8]);
  return {
    type: preferred === MARKDOWN_UTF8 ? 'markdown' : preferred === HTML_UTF8 ? 'html' : null,
    acceptsHtml: negotiator.mediaType([HTML_UTF8]) === HTML_UTF8,
  } as const;
}

export function isPageRequest(request: Request): boolean {
  return (request.method === 'GET' || request.method === 'HEAD') &&
    !request.headers.has('upgrade') &&
    !request.headers.has('rsc') && !request.headers.has('next-router-prefetch') &&
    !request.headers.has('next-router-state-tree') && !request.headers.has('next-router-segment-prefetch') &&
    request.headers.get('purpose') !== 'prefetch' && request.headers.get('sec-purpose') !== 'prefetch';
}

export function appendVaryAccept(headers: Headers): void {
  const fields = headers.get('Vary')?.split(',').map((field) => field.trim().toLowerCase());
  if (!fields?.includes('*') && !fields?.includes('accept')) headers.append('Vary', 'Accept');
}

export function mediaType(headers: Headers): string | undefined {
  return headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase();
}

export function plain(status: number, message: string, method = 'GET'): Response {
  return new Response(method === 'HEAD' ? null : message + '\n', {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Accept' },
  });
}

export function markdownResponse(body: string | ReadableStream<Uint8Array> | null, method: string): Response {
  if (method === 'HEAD' && body instanceof ReadableStream) void body.cancel().catch(() => {});
  return new Response(method === 'HEAD' ? null : body, {
    headers: { 'Content-Type': MARKDOWN_UTF8, 'Cache-Control': 'no-store', Vary: 'Accept' },
  });
}

export function withVary(response: Response): Response {
  const headers = new Headers(response.headers);
  appendVaryAccept(headers);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export function originResponse(response: Response, method: string, noStore = false): Response {
  const headers = new Headers(response.headers);
  for (const name of ['Content-Length', 'Content-Encoding', 'Transfer-Encoding', 'Connection', 'Keep-Alive']) {
    headers.delete(name);
  }
  if (noStore) {
    headers.delete('CDN-Cache-Control');
    headers.delete('Vercel-CDN-Cache-Control');
    headers.set('Cache-Control', 'no-store');
  }
  appendVaryAccept(headers);
  const noBody = method === 'HEAD' || [204, 205, 304].includes(response.status);
  if (noBody) void response.body?.cancel().catch(() => {});
  return new Response(noBody ? null : response.body, { status: response.status, headers });
}

export class BodyTooLarge extends Error {}

export async function readBody(message: Request | Response, maxBytes: number): Promise<string> {
  if (!message.body) return '';
  if (Number(message.headers.get('content-length')) > maxBytes) {
    void message.body.cancel().catch(() => {});
    throw new BodyTooLarge();
  }
  const reader = message.body.getReader();
  const decoder = new TextDecoder();
  const chunks: string[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return chunks.join('') + decoder.decode();
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        void reader.cancel().catch(() => {});
        throw new BodyTooLarge();
      }
      chunks.push(decoder.decode(value, { stream: true }));
    }
  } finally {
    reader.releaseLock();
  }
}
