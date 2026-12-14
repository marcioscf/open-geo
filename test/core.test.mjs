import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, readdir, rm, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { htmlToMarkdown } from 'geo-markdown';
import { createCloudflareMarkdownHandler } from 'geo-markdown/cloudflare';
import { createFileStore } from 'geo-markdown/storage/fs';
import { createRedisStore } from 'geo-markdown/storage/redis';
import { CAPTURE_COOKIE, createCaptureGrant } from '../dist/grant.js';

const origin = 'https://site.example';
const secret = 'local-test-secret-at-least-thirty-two-bytes';
const publicHtml = '<nav>Menu</nav><main><h1>Página</h1><p>Texto público.</p></main>';
const html = (headers = {}) => new Response(publicHtml, { headers: { 'Content-Type': 'text/html', ...headers } });

function fixture({ options = {}, fetchOrigin, store } = {}) {
  const entries = new Map();
  const calls = [];
  const handle = createCloudflareMarkdownHandler({ origin, routes: ['/docs/**'], clientRoutes: ['/docs/client'], ...options }, {
    captureSecret: secret,
    store: store ?? {
      async get(key) { return entries.get(key)?.body ?? null; },
      async set(key, body, ttl) { entries.set(key, { body, ttl }); },
    },
    async fetchOrigin(request) {
      const { pathname } = new URL(request.url);
      calls.push(pathname);
      if (fetchOrigin) return fetchOrigin(request, pathname);
      if (pathname.startsWith('/geo-markdown/')) return new Response(null, { status: 404 });
      return html({ Vary: 'RSC' });
    },
  });
  const request = (path, accept, init = {}) => {
    const headers = new Headers(init.headers);
    if (accept !== undefined) headers.set('Accept', accept);
    return handle(new Request(origin + path, { ...init, headers }));
  };
  return { request, entries, calls };
}

test('negotiates by quality, specificity and client order', async () => {
  const { request } = fixture();
  const cases = [
    [undefined, 'text/html'], ['*/*', 'text/html'], ['text/*', 'text/html'],
    ['text/markdown, text/html, */*', 'text/markdown'], ['text/html, text/markdown', 'text/html'],
    ['*/*, text/markdown', 'text/markdown'], ['Text/Markdown; charset=utf-8', 'text/markdown'],
    ['text/markdown;q=0.3, text/html;q=0.8', 'text/html'], ['text/markdown;q=0, */*', 'text/html'],
    ['text/html;q=0, text/markdown', 'text/markdown'], ['application/json', 406],
  ];
  for (const [accept, expected] of cases) {
    const response = await request('/docs/guide', accept);
    if (typeof expected === 'number') assert.equal(response.status, expected, accept);
    else assert.ok(response.headers.get('content-type').startsWith(expected), accept);
    assert.match(response.headers.get('vary'), /\baccept\b/i, accept);
    if (expected === 'text/html') assert.match(response.headers.get('vary'), /\bRSC\b/);
  }
});

test('passes through queries, credentials, framework traffic and assets', async () => {
  const { request, calls } = fixture();
  for (const [path, headers] of [
    ['/docs/guide?draft=1', {}], ['/docs/guide', { Cookie: 'session=1' }],
    ['/docs/guide', { Authorization: 'Bearer example' }], ['/docs/guide', { RSC: '1' }],
    ['/private', {}], ['/docs/main.css', {}],
  ]) {
    assert.match((await request(path, 'text/markdown', { headers })).headers.get('content-type'), /text\/html/);
  }
  assert.equal(calls.length, 6);
});

test('prioritizes authored Markdown and reuses generated files for GET and HEAD', async () => {
  const written = '    an indented code block\n';
  const { request, calls, entries } = fixture({
    fetchOrigin(request, pathname) {
      if (pathname === '/geo-markdown/docs/manual/index.md') {
        return new Response(written, { headers: { 'Content-Type': 'text/markdown' } });
      }
      if (pathname.startsWith('/geo-markdown/')) return new Response(null, { status: 404 });
      assert.equal(request.headers.get('accept'), 'text/html');
      return html();
    },
  });
  assert.equal(await (await request('/docs/manual', 'text/markdown')).text(), written);
  assert.equal(calls.length, 1);
  const first = await request('/docs/guide', 'text/markdown');
  assert.equal(first.headers.get('cache-control'), 'no-store');
  assert.match(await first.text(), /# Página/);
  const head = await request('/docs/guide', 'text/markdown', { method: 'HEAD' });
  assert.equal(await head.text(), '');
  assert.equal(head.headers.get('content-type'), first.headers.get('content-type'));
  assert.equal([...entries.values()][0].ttl, 900);
  assert.equal(calls.filter((path) => path === '/docs/guide').length, 1);
});

test('converts semantic HTML while omitting scripts, navigation and unsafe schemes', () => {
  const markdown = htmlToMarkdown('<nav>Menu</nav><main><h1>Manual</h1><script>hidden()</script><div hidden>Oculto</div>' +
    '<a href="../install">Instalação</a><a href="javascript:alert(1)">Externo</a><pre><code>echo test</code></pre>' +
    '<table><tr><th>Versão</th><th>Estado</th></tr><tr><td>1</td><td>Pronto</td></tr></table></main>', origin + '/docs/guide');
  assert.match(markdown, /# Manual/);
  assert.match(markdown, /\[Instalação\]\(https:\/\/site\.example\/install\)/);
  assert.match(markdown, /echo test/);
  assert.match(markdown, /\| Versão\s+\| Estado\s+\|/);
  assert.doesNotMatch(markdown, /Menu|Oculto|javascript|hidden/);
});

test('validates captures before updating the snapshot', async () => {
  const { request, entries } = fixture({ options: { maxHtmlBytes: 512, snapshotTtlSeconds: 60 } });
  const path = '/docs/client';
  assert.equal((await request(path, 'text/markdown')).status, 503);
  assert.equal((await request(path, 'text/markdown, text/html')).headers.get('content-type'), 'text/html');
  const capture = (body, token, requestOrigin = origin) => request('/geo-markdown-internal/capture?path=' + encodeURIComponent(path), undefined, {
    method: 'POST', headers: { Origin: requestOrigin, 'Content-Type': 'text/html', ...(token ? { Cookie: CAPTURE_COOKIE + '=' + token } : {}) }, body,
  });
  const proof = await createCaptureGrant(secret, new URL(path, origin));
  const wrong = await createCaptureGrant(secret, new URL('/docs/other', origin));
  assert.equal((await capture(publicHtml)).status, 403);
  assert.equal((await capture(publicHtml, wrong)).status, 403);
  assert.equal((await capture(publicHtml, proof, 'https://other.example')).status, 403);
  assert.equal((await capture('a'.repeat(513), proof)).status, 413);
  assert.equal((await capture('<script>empty()</script>', proof)).status, 422);
  assert.equal((await capture('<main><h1>Dados carregados</h1></main>', proof)).status, 204);
  assert.equal([...entries.values()][0].ttl, 60);
  assert.match(await (await request(path, 'text/markdown')).text(), /Dados carregados/);
});

test('honors origin policy, status codes and cache failures', async () => {
  const { request, entries } = fixture({
    fetchOrigin(_request, pathname) {
      if (pathname === '/docs/redirect') return new Response(null, { status: 308, headers: { Location: '/docs/guide' } });
      if (pathname === '/docs/private') return html({ 'Cache-Control': 'private, no-store' });
      if (pathname === '/docs/visitor') return html({ 'Set-Cookie': 'user=1' });
      return new Response(null, { status: 404 });
    },
  });
  assert.equal((await request('/docs/missing', 'text/markdown')).status, 404);
  assert.equal((await request('/docs/redirect', 'text/markdown')).headers.get('location'), '/docs/guide');
  assert.match(await (await request('/docs/private', 'text/markdown')).text(), /# Página/);
  assert.equal(entries.size, 0);
  assert.equal((await request('/docs/visitor', 'text/markdown')).status, 502);
  const broken = fixture({ store: { async get() { throw Error('offline'); }, async set() { throw Error('offline'); } } });
  assert.match(await (await broken.request('/docs/guide', 'text/markdown')).text(), /# Página/);
});

test('writes complete files atomically and expires them', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'geo-files-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const store = createFileStore(directory);
  const values = ['# First\n'.repeat(100), '# Second\n'.repeat(100)];
  await Promise.all(values.map((body) => store.set('key', body, 60)));
  const [file, ...others] = await readdir(directory);
  assert.equal(others.length, 0);
  assert.match(file, /^[a-f0-9]+\.md$/);
  assert.ok(values.includes(await store.get('key', 60)));
  const expired = new Date(Date.now() - 120_000);
  await utimes(join(directory, file), expired, expired);
  assert.equal(await store.get('key', 60), null);
});

test('sends atomic Redis SET with expiry and stops on redirects', async (t) => {
  const calls = [];
  const server = createServer(async (request, response) => {
    const pieces = [];
    for await (const piece of request) pieces.push(piece);
    const command = JSON.parse(Buffer.concat(pieces));
    calls.push([request.headers.authorization, ...command]);
    if (command[1] === 'geo-markdown:redirect') {
      response.writeHead(307, { Location: '/unexpected' }).end();
      return;
    }
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify({ result: command[0] === 'SET' ? 'OK' : '# Saved\n' }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const store = createRedisStore({ url: 'http://127.0.0.1:' + server.address().port, token: 'local-token' });
  await store.set('key', '# Saved\n', 15);
  assert.equal(await store.get('key', 15), '# Saved\n');
  await assert.rejects(store.get('redirect', 15), /307/);
  assert.deepEqual(calls, [
    ['Bearer local-token', 'SET', 'geo-markdown:key', '# Saved\n', 'EX', 15],
    ['Bearer local-token', 'GET', 'geo-markdown:key'],
    ['Bearer local-token', 'GET', 'geo-markdown:redirect'],
  ]);
});
