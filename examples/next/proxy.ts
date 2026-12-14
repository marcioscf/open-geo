import { createNextMarkdownProxy } from 'geo-markdown/next';
import { options } from './geo.config';

export const proxy = createNextMarkdownProxy(options);

export const config = {
  matcher: ['/((?!_next(?:/|$)|api(?:/|$)).*)'],
};
