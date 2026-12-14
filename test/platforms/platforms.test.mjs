import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { cp, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { CAPTURE_COOKIE, createCaptureGrant } from '../../dist/grant.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const run = promisify(execFile);
const secret = randomBytes(32).toString('hex');
const env = {
  ...process.env,
  NEXT_TELEMETRY_DISABLED: '1',
  WRANGLER_SEND_METRICS: 'false',
  GEO_CAPTURE_SECRET: secret,
};

async function command(executable, args, cwd, options = {}) {
  try {
    return await run(executable, args, { cwd, env: { ...env, ...options }, maxBuffer: 2 * 1024 * 1024 });
  } catch (error) {
    throw new Error([error.message, error.stdout, error.stderr].filter(Boolean).join('\n'), { cause: error });
  }
}

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}

async function redis(t) {
  const entries = new Map();
  const server = createServer(async (request, response) => {
    try {
      assert.equal(request.headers.authorization, 'Bearer test-redis');
      const pieces = [];
      for await (const piece of request) pieces.push(piece);
      const [operation, key, value, option, ttl] = JSON.parse(Buffer.concat(pieces));
      if (operation === 'SET') {
        assert.equal(option, 'EX');
        entries.set(key, { value, ttl });
      } else assert.equal(operation, 'GET');
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ result: operation === 'SET' ? 'OK' : entries.get(key)?.value ?? null }));
    } catch {
      response.writeHead(400).end();
    }
  });
  const port = await listen(server);
  t.after(() => server.close());
  return { entries, url: 'http://127.0.0.1:' + port };
}

async function serveNext(t, app, options) {
  const reservation = createServer();
  const port = await listen(reservation);
  await new Promise((resolve) => reservation.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const child = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', String(port)], {
    cwd: app, env: { ...env, ...options, GEO_ORIGIN: origin }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  for (const output of [child.stdout, child.stderr]) output.on('data', (chunk) => { logs += chunk; });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill();
      await once(child, 'exit');
    }
  });
  for (let attempt = 0; attempt < 80 && child.exitCode === null; attempt++) {
    try {
      if ((await fetch(origin + '/api/client-content')).ok) return origin;
    } catch {
      // Wait for the production server socket.
    }
    await delay(100);
  }
  throw new Error('Next.js did not start.\n' + logs);
}

const deferredText = 'Conteúdo público carregado assincronamente.';
const renderTitle = 'Exemplo de negociação de Markdown';

async function checkNext(app, origin) {
  const request = (path, accept, method = 'GET') => fetch(origin + path, { method, headers: { Accept: accept } });
  const html = await request('/', 'text/html');
  assert.equal(html.status, 200);
  assert.match(html.headers.get('vary'), /\baccept\b/i);
  assert.match(html.headers.get('vary'), /\brsc\b/i);
  assert.match(html.headers.get('content-type'), /^text\/html/);
  assert.match(await html.text(), /<h1>/);

  const markdown = await request('/', 'text/markdown');
  assert.equal(markdown.status, 200);
  assert.match(markdown.headers.get('content-type'), /^text\/markdown/);
  assert.ok((await markdown.text()).startsWith('# ' + renderTitle));
  const head = await request('/', 'text/markdown', 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  assert.match((await request('/', 'text/html', 'HEAD')).headers.get('content-type'), /^text\/html/);
  assert.match(await (await request('/docs/manual', 'text/markdown')).text(), /Versão Markdown do manual/);
  assert.equal((await request('/docs/manual', 'application/json')).status, 406);
  assert.equal((await request('/geo-markdown-internal/render', 'text/markdown')).status, 404);
  assert.equal((await request('/docs/client', 'text/markdown')).status, 503);

  const browser = await chromium.launch({ executablePath: env.GEO_CHROMIUM_PATH });
  try {
    const page = await browser.newPage();
    let submissions = 0;
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.endsWith('/capture')) submissions++;
    });
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
    await page.getByRole('link', { name: 'Exemplo client-side' }).click();
    await page.getByText(deferredText).waitFor();
    assert.equal(submissions, 0);
  } finally {
    await browser.close();
  }

  await command(process.execPath, ['node_modules/geo-markdown/dist/cli.js', 'capture', origin + '/docs/client'], app);
  const captured = await request('/docs/client', 'text/markdown');
  assert.equal(captured.status, 200);
  const content = await captured.text();
  assert.ok(content.includes(deferredText), content);
  assert.doesNotMatch(content, /Carregando conteúdo/);
}

test('installs the tarball and exercises Next.js Node and Edge production builds', { timeout: 180_000 }, async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'geo-platforms-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const app = join(directory, 'app');
  const { stdout } = await command('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', directory], root);
  const tarball = join(directory, JSON.parse(stdout)[0].filename);
  await cp(join(root, 'examples/next'), app, {
    recursive: true,
    filter: (path) => !/(?:^|\/)(?:\.next|node_modules|\.geo-markdown|next-env\.d\.ts)(?:\/|$)/.test(path),
  });
  const manifest = join(app, 'package.json');
  const packageData = JSON.parse(await readFile(manifest, 'utf8'));
  packageData.dependencies['geo-markdown'] = 'file:' + tarball;
  packageData.devDependencies.playwright = '^1.57.0';
  await writeFile(manifest, JSON.stringify(packageData));
  await command('npm', ['install', '--prefer-offline', '--ignore-scripts', '--no-audit', '--no-fund'], app);

  await t.test('Node with filesystem', async (nodeTest) => {
    const cacheDir = join(directory, 'cache');
    const options = { GEO_CACHE_DIR: cacheDir };
    await command(process.execPath, ['node_modules/next/dist/bin/next', 'build'], app, options);
    await checkNext(app, await serveNext(nodeTest, app, options));
    assert.equal((await readdir(cacheDir)).filter((name) => name.endsWith('.md')).length, 2);
  });

  await t.test('Edge with Redis REST', async (edgeTest) => {
    const storage = await redis(edgeTest);
    const options = { UPSTASH_REDIS_REST_URL: storage.url, UPSTASH_REDIS_REST_TOKEN: 'test-redis' };
    for (const handler of ['render', 'capture']) {
      const route = join(app, 'app', 'geo-markdown-internal', handler, 'route.ts');
      const code = (await readFile(route, 'utf8'))
        .replace("import { createFileStore } from 'geo-markdown/storage/fs';", "import { createRedisStore } from 'geo-markdown/storage/redis';\n\nexport const runtime = 'edge';")
        .replace('createFileStore(process.env.GEO_CACHE_DIR)', "createRedisStore({ url: process.env.UPSTASH_REDIS_REST_URL!, token: process.env.UPSTASH_REDIS_REST_TOKEN! })");
      await writeFile(route, code);
    }
    await command(process.execPath, ['node_modules/next/dist/bin/next', 'build'], app, options);
    await checkNext(app, await serveNext(edgeTest, app, options));
    assert.deepEqual([...storage.entries.values()].map(({ ttl }) => ttl).sort((a, b) => a - b), [900, 604800]);
  });
});

test('runs the Cloudflare Worker and OpenNext origin together in workerd', { timeout: 120_000 }, async (t) => {
  const storage = await redis(t);
  const origin = 'https://site.example';
  await command('npm', ['run', 'build:worker', '--workspace', 'examples/cloudflare/origin'], root);
  const { createTestHarness } = await import('wrangler');
  const harness = createTestHarness({
    root,
    workers: [
      {
        configPath: 'examples/cloudflare/wrangler.jsonc',
        vars: { GEO_ORIGIN: origin },
        secrets: {
          UPSTASH_REDIS_REST_URL: storage.url,
          UPSTASH_REDIS_REST_TOKEN: 'test-redis',
          GEO_CAPTURE_SECRET: secret,
        },
      },
      { configPath: 'examples/cloudflare/origin/wrangler.jsonc' },
    ],
  });
  t.after(() => harness.close());
  await harness.listen();
  const front = harness.getWorker('geo-markdown-front');
  const request = (path, accept, method = 'GET') => front.fetch(origin + path, { method, headers: { Accept: accept } });
  const markdown = await request('/', 'text/markdown');
  assert.equal(markdown.status, 200);
  assert.ok((await markdown.text()).startsWith('# ' + renderTitle));
  assert.equal(storage.entries.size, 1);
  const html = await request('/', 'text/html');
  assert.ok((await html.text()).includes('<h1>' + renderTitle));
  assert.match(html.headers.get('vary'), /\baccept\b/i);
  assert.match((await request('/', 'text/markdown', 'HEAD')).headers.get('content-type'), /^text\/markdown/);
  assert.match(await (await request('/docs/manual', 'text/markdown')).text(), /Versão Markdown do manual/);

  const path = '/docs/client';
  assert.equal((await request(path, 'text/markdown')).status, 503);
  const proof = await createCaptureGrant(secret, new URL(path, origin));
  const capture = await front.fetch(origin + '/geo-markdown-internal/capture?path=' + encodeURIComponent(path), {
    method: 'POST',
    headers: { Origin: origin, Cookie: CAPTURE_COOKIE + '=' + proof, 'Content-Type': 'text/html' },
    body: '<main><h1>Snapshot client-side publicado no Worker</h1></main>',
  });
  assert.equal(capture.status, 204);
  assert.match(await (await request(path, 'text/markdown')).text(), /Snapshot client-side publicado no Worker/);
});
