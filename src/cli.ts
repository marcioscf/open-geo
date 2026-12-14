#!/usr/bin/env node
import { CAPTURE_PATH, isPathname } from './config.js';
import { CAPTURE_COOKIE, createCaptureGrant, grantLifetime } from './grant.js';

async function run(args: string[]) {
  const [command, value] = args;
  const usage = 'Usage: geo-markdown capture <public-page-url>';
  if (command === '--help' || command === '-h') {
    console.log(usage);
    return;
  }
  if (command !== 'capture' || !value || args.length !== 2) throw new Error(usage);

  const pageUrl = new URL(value);
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(pageUrl.hostname);
  const validProtocol = pageUrl.protocol === 'https:' || (pageUrl.protocol === 'http:' && loopback);
  if (!validProtocol || pageUrl.search || pageUrl.hash || pageUrl.username || pageUrl.password || !isPathname(pageUrl.pathname)) {
    throw new Error('Use the canonical HTTPS page URL, or HTTP on localhost, without query, fragment or credentials');
  }
  const secret = process.env.GEO_CAPTURE_SECRET;
  if (!secret) throw new Error('Set GEO_CAPTURE_SECRET to the same value as on the application');
  const grant = await createCaptureGrant(secret, pageUrl);
  const { chromium } = await import('playwright').catch(() => {
    throw new Error('Install Playwright with npm install -D playwright, then run npx playwright install chromium');
  });
  const browser = await chromium.launch({ executablePath: process.env.GEO_CHROMIUM_PATH });
  try {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    await context.addCookies([{
      name: CAPTURE_COOKIE,
      value: grant,
      domain: pageUrl.hostname,
      path: CAPTURE_PATH,
      httpOnly: true,
      secure: pageUrl.protocol === 'https:',
      sameSite: 'Strict',
      expires: Math.floor(Date.now() / 1000) + grantLifetime,
    }]);
    await context.addInitScript(({ origin, pathname }) => {
      if (window === window.top && window.location.origin === origin && window.location.pathname === pathname) {
        window.__geoMarkdownCapturePath = pathname;
      }
    }, { origin: pageUrl.origin, pathname: pageUrl.pathname });

    const page = await context.newPage();
    const endpoint = new URL(CAPTURE_PATH, pageUrl);
    endpoint.searchParams.set('path', pageUrl.pathname);
    const [response] = await Promise.all([
      page.waitForResponse((candidate) => candidate.url() === endpoint.href && candidate.request().method() === 'POST'),
      page.goto(pageUrl.href, { waitUntil: 'domcontentloaded' }).then((navigation) => {
        if (!navigation?.ok() || navigation.url() !== pageUrl.href) {
          throw new Error('The browser did not receive the requested public page at its canonical URL');
        }
      }),
    ]);
    if (response.status() !== 204) throw new Error('Capture failed with HTTP ' + response.status());
    console.log('Markdown captured for ' + pageUrl.pathname);
  } finally {
    await browser.close();
  }
}

run(process.argv.slice(2)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
