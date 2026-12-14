import { createNextMarkdownRoute } from 'geo-markdown/next';
import { createFileStore } from 'geo-markdown/storage/fs';
import { options } from '../../../geo.config';

const handlers = createNextMarkdownRoute(options, { store: createFileStore(process.env.GEO_CACHE_DIR) });
export const GET = handlers.GET;
export const HEAD = handlers.HEAD;
