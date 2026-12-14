import { createNextMarkdownRoute } from 'geo-markdown/next';
import { createFileStore } from 'geo-markdown/storage/fs';
import { options } from '../../../geo.config';

const handlers = createNextMarkdownRoute(options, {
  store: createFileStore(process.env.GEO_CACHE_DIR),
  captureSecret: process.env.GEO_CAPTURE_SECRET,
});
export const POST = handlers.POST;
