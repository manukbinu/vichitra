import { existsSync, readFileSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { AdminRuntimeConfig, ContentStoreError } from '@vichitra/shared';
import { LocalFileStore, localContentDir, md5Etag, resolveKey } from './local-store.ts';
import { ensureLocalContent, resetLocalContent } from './seed.ts';

/**
 * vichitraLocal() — dev-only Vite plugin that stands in for S3 + CloudFront so the
 * whole product runs locally with NO AWS account:
 *
 *  Both roles (web + admin), dev and `vite preview`:
 *    GET  /content/{settings|gallery|posts}.json   read-only, ETag + 304, Cache-Control: no-cache
 *    GET  /media/**                                read-only
 *
 *  role 'admin' only (dev server only, loopback only):
 *    GET    /config.json                         AdminRuntimeConfig with mode "local"
 *    GET    /__local/json?key=content/x.json     200 body + ETag header | 404 {code,message}
 *    PUT    /__local/json?key=content/x.json     body = JSON text; header If-Match: <etag> OR If-None-Match: *
 *                                                200 + ETag | 412 {code:'precondition-failed'|'already-exists'}
 *                                                | 404 {code:'deleted-elsewhere'} | 400
 *    PUT    /__local/file?key=media/…/960.webp   raw body; Content-Type + Cache-Control headers
 *                                                200 | 412 {code:'already-exists'} | 400 | 413
 *    DELETE /__local/file?key=media/…            204
 *    POST   /__local/invalidate                  {paths:string[]} → 200 (no-op stand-in for CloudFront)
 *    POST   /__local/reset                       {demo?:boolean, now?:ISO} → 200 (e2e helper)
 *
 * Files live in .local-content/ (or $VICHITRA_CONTENT_DIR). Never part of a production build.
 */
export interface VichitraLocalOptions {
  role: 'web' | 'admin';
  /** Public site origin the admin links to (default http://localhost:5173). */
  siteUrl?: string;
}

const MAX_UPLOAD_BYTES = 30 * 1024 * 1024;

const TYPES: Record<string, string> = {
  json: 'application/json; charset=utf-8',
  webp: 'image/webp',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
};

function send(
  res: ServerResponse,
  status: number,
  body?: unknown,
  headers: Record<string, string> = {},
) {
  res.statusCode = status;
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  if (body === undefined) return res.end();
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

function sendError(res: ServerResponse, e: unknown) {
  if (e instanceof ContentStoreError)
    return send(res, e.status ?? 500, { code: e.code, message: e.message });
  return send(res, 500, { code: 'unknown', message: (e as Error).message });
}

async function readBody(req: IncomingMessage, limit = MAX_UPLOAD_BYTES): Promise<Uint8Array> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > limit) throw new ContentStoreError('unknown', 'Upload too large', 413);
    chunks.push(chunk as Buffer);
  }
  return new Uint8Array(Buffer.concat(chunks));
}

/** Static GET for /content/* and /media/* from the local content folder. */
function serveContent(root: string) {
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = new URL(req.url ?? '/', 'http://local');
    const key = decodeURIComponent(url.pathname.slice(1));
    if (!(key.startsWith('content/') || key.startsWith('media/'))) return next();
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405);
    let file: string;
    try {
      file = resolveKey(root, key);
    } catch {
      return send(res, 404, { code: 'not-found', message: key });
    }
    if (!existsSync(file) || !statSync(file).isFile())
      return send(res, 404, { code: 'not-found', message: key });
    const bytes = readFileSync(file);
    const etag = md5Etag(bytes);
    const ext = key.split('.').pop() ?? '';
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Content-Type', TYPES[ext] ?? 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.headers['if-none-match'] === etag) return send(res, 304);
    res.statusCode = 200;
    res.end(req.method === 'HEAD' ? undefined : bytes);
  };
}

function isLoopback(host: string | boolean | undefined): boolean {
  return (
    host === undefined ||
    host === false ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1'
  );
}

export function vichitraLocal(options: VichitraLocalOptions): Plugin {
  const siteUrl = options.siteUrl ?? 'http://localhost:5173';
  return {
    name: 'vichitra-local',
    apply: 'serve',
    configureServer(server) {
      const root = localContentDir();
      ensureLocalContent(root);
      server.middlewares.use(serveContent(root));
      if (options.role !== 'admin') return;

      const host = server.config.server.host;
      if (!isLoopback(host)) {
        server.config.logger.warn(
          '[vichitra-local] write API disabled: dev server is exposed beyond localhost (server.host set).',
        );
        return;
      }

      const store = new LocalFileStore(root, `${siteUrl}/`);
      const config: AdminRuntimeConfig = AdminRuntimeConfig.parse({
        schemaVersion: 1,
        mode: 'local',
        region: '',
        userPoolId: '',
        userPoolClientId: '',
        identityPoolId: '',
        contentBucket: '',
        siteDistributionId: '',
        siteUrl,
      });

      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://local');
        try {
          if (url.pathname === '/config.json' && req.method === 'GET')
            return send(res, 200, config, { 'Cache-Control': 'no-store' });
          if (!url.pathname.startsWith('/__local/')) return next();
          const key = url.searchParams.get('key') ?? '';

          if (url.pathname === '/__local/json') {
            if (req.method === 'GET') {
              const hit = await store.getJson(key);
              if (!hit) return send(res, 404, { code: 'not-found', message: `${key} not found` });
              return send(res, 200, hit.data, { ETag: hit.etag, 'Cache-Control': 'no-store' });
            }
            if (req.method === 'PUT') {
              const text = new TextDecoder().decode(await readBody(req, 2 * 1024 * 1024));
              const ifMatch = req.headers['if-match'];
              const ifNoneMatch = req.headers['if-none-match'] === '*' ? '*' : undefined;
              const { etag } = await store.putJson(key, JSON.parse(text) as unknown, {
                ifMatch: typeof ifMatch === 'string' ? ifMatch : undefined,
                ifNoneMatch,
              });
              return send(res, 200, { etag }, { ETag: etag });
            }
          }

          if (url.pathname === '/__local/file') {
            if (req.method === 'PUT') {
              const body = await readBody(req);
              await store.putFile(key, body, {
                contentType: String(req.headers['content-type'] ?? 'application/octet-stream'),
                cacheControl: String(req.headers['cache-control'] ?? ''),
              });
              return send(res, 200, { ok: true });
            }
            if (req.method === 'DELETE') {
              await store.deleteFile(key);
              return send(res, 204);
            }
          }

          if (url.pathname === '/__local/invalidate' && req.method === 'POST') {
            const body = JSON.parse(
              new TextDecoder().decode(await readBody(req, 64 * 1024)) || '{}',
            ) as {
              paths?: string[];
            };
            server.config.logger.info(
              `[vichitra-local] invalidate ${(body.paths ?? []).join(', ')}`,
            );
            return send(res, 200, { ok: true });
          }

          if (url.pathname === '/__local/reset' && req.method === 'POST') {
            const body = JSON.parse(
              new TextDecoder().decode(await readBody(req, 64 * 1024)) || '{}',
            ) as {
              demo?: boolean;
              now?: string;
            };
            resetLocalContent({
              dir: root,
              demo: body.demo,
              now: body.now ? new Date(body.now) : undefined,
            });
            return send(res, 200, { ok: true });
          }

          return send(res, 404, { code: 'not-found', message: url.pathname });
        } catch (e) {
          if (e instanceof SyntaxError)
            return send(res, 400, { code: 'unknown', message: 'Invalid JSON' });
          return sendError(res, e);
        }
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use(serveContent(localContentDir()));
    },
  };
}
