import { createServer, request as httpRequest, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fetchShareMeta, injectMeta, shareSlug } from './share-meta.ts';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

/**
 * The built web app, served as it is, with two additions the browser app cannot make
 * itself: requests for /api go to the API, and an invitation's address gets the event's
 * own link-preview tags (D11).
 */
export function createWebServer(options: { dist: string; apiOrigin: string }): Server {
  const dist = resolve(options.dist);
  const api = new URL(options.apiOrigin);

  const proxy = (req: IncomingMessage, res: ServerResponse) => {
    const upstream = httpRequest(
      { host: api.hostname, port: api.port || 80, method: req.method, path: req.url, headers: { ...req.headers, host: api.host } },
      (up) => {
        res.writeHead(up.statusCode ?? 502, up.headers);
        up.pipe(res);
      },
    );
    upstream.on('error', () => {
      if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'text/plain' });
      res.end('The API is not answering.');
    });
    req.pipe(upstream);
  };

  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (url.pathname.startsWith('/api/')) return proxy(req, res);
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405).end();
        return;
      }

      // A file of the build, if the path is one and stays inside the build folder.
      const file = resolve(dist, `.${decodeURIComponent(url.pathname)}`);
      if (file.startsWith(dist + sep) && (await stat(file).then((s) => s.isFile()).catch(() => false))) {
        res.writeHead(200, {
          'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
          // Files in /assets have the content's fingerprint in their name.
          'Cache-Control': url.pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=300',
        });
        res.end(req.method === 'HEAD' ? undefined : await readFile(file));
        return;
      }

      // Any other address is a page of the app: the same HTML, with an invitation's tags when it is one.
      let html = await readFile(resolve(dist, 'index.html'), 'utf8');
      const slug = shareSlug(url.pathname);
      const meta = slug ? await fetchShareMeta(options.apiOrigin, slug) : null;
      if (meta) html = injectMeta(html, meta);
      res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' });
      res.end(req.method === 'HEAD' ? undefined : html);
    } catch {
      res.writeHead(500, { 'Content-Type': 'text/plain' }).end('Something went wrong.');
    }
  });
}

// `npm run serve`: after `npm run build`.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 4173);
  const apiOrigin = process.env.API_ORIGIN ?? 'http://localhost:3000';
  createWebServer({ dist: resolve(import.meta.dirname, '../dist'), apiOrigin }).listen(port, () => {
    console.log(`Hello Kalyani web on http://localhost:${port} (API at ${apiOrigin})`);
  });
}
