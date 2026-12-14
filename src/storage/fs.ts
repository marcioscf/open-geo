import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, rename, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { MarkdownStore } from '../config.js';

export function createFileStore(directory = '.geo-markdown/cache'): MarkdownStore {
  const root = resolve(directory);
  const filename = (key: string) => join(root, createHash('sha256').update(key).digest('hex') + '.md');

  return {
    async get(key, ttlSeconds) {
      const file = await open(filename(key), 'r').catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return null;
        throw error;
      });
      if (!file) return null;
      try {
        const { mtimeMs } = await file.stat();
        if (mtimeMs + ttlSeconds * 1000 <= Date.now()) return null;
        return await file.readFile('utf8');
      } finally {
        await file.close();
      }
    },
    async set(key, markdown) {
      await mkdir(root, { recursive: true });
      const destination = filename(key);
      const temporary = destination + '.' + randomUUID() + '.tmp';
      try {
        await writeFile(temporary, markdown, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
        await rename(temporary, destination);
      } finally {
        await unlink(temporary).catch((error: NodeJS.ErrnoException) => {
          if (error.code !== 'ENOENT') throw error;
        });
      }
    },
  };
}
