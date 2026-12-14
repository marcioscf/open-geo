'use client';

import { CAPTURE_PATH } from './config.js';

declare global {
  interface Window {
    __geoMarkdownCapturePath?: string;
  }
}

const pending = new Map<string, Promise<void>>();

export async function signalMarkdownReady(): Promise<void> {
  if (typeof window === 'undefined' || window.__geoMarkdownCapturePath !== window.location.pathname ||
      window.location.search || window !== window.top) return;
  const pathname = window.location.pathname;
  const current = pending.get(pathname);
  if (current) return current;

  const submission = upload(pathname);
  pending.set(pathname, submission);
  try {
    await submission;
  } catch (error) {
    pending.delete(pathname);
    throw error;
  }
}

async function upload(pathname: string) {
  if (document.readyState === 'loading') {
    await new Promise<void>((resolve) => document.addEventListener('DOMContentLoaded', () => resolve(), { once: true }));
  }
  if (window.location.pathname !== pathname || window.location.search) return;
  const clone = document.documentElement.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('script, form, input, textarea, select, iframe, template').forEach((element) => element.remove());
  const endpoint = new URL(CAPTURE_PATH, window.location.origin);
  endpoint.searchParams.set('path', pathname);
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
    credentials: 'same-origin',
    redirect: 'error',
    body: '<!doctype html>\n' + clone.outerHTML,
  });
  if (response.status !== 204) throw new Error('Markdown capture refused (' + response.status + ')');
}
