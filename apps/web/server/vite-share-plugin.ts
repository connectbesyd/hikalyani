import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { fetchShareMeta, injectMeta, shareSlug } from './share-meta.ts';

/** In development: gives an invitation's address the event's own link-preview tags, as the production server does. */
export function shareMetaPlugin(apiOrigin: string): Plugin {
  return {
    name: 'share-meta',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        try {
          if (req.method !== 'GET' || !req.url) return next();
          const slug = shareSlug(new URL(req.url, 'http://localhost').pathname);
          if (!slug || !String(req.headers.accept ?? '').includes('text/html')) return next();
          const meta = await fetchShareMeta(apiOrigin, slug);
          if (!meta) return next();
          const html = await server.transformIndexHtml(req.url, await readFile(resolve(server.config.root, 'index.html'), 'utf8'));
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(injectMeta(html, meta));
        } catch {
          next();
        }
      });
    },
  };
}
