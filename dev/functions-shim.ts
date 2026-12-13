import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin, ViteDevServer } from 'vite';

const PREFIX = '/.netlify/functions/';
// The one route outside PREFIX: the redirect URI of the Bilt Member MCP
// sign-in (`<origin>/callback`), served by the same function as
// `/.netlify/functions/bilt-oauth-callback` (netlify.toml has the same rule).
const CALLBACK_ROUTE = '/callback';
const CALLBACK_FUNCTION = 'bilt-oauth-callback';

function jsonResponse(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks);
}

async function toWebRequest(req: IncomingMessage): Promise<Request> {
  const host = req.headers.host ?? 'localhost';
  const url = `http://${host}${req.url ?? '/'}`;
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) for (const v of value) headers.append(key, v);
    else headers.set(key, value);
  }
  const method = (req.method ?? 'GET').toUpperCase();
  const init: RequestInit = { method, headers };
  if (method !== 'GET' && method !== 'HEAD') {
    const body = await readBody(req);
    if (body.length > 0) init.body = new Uint8Array(body);
  }
  return new Request(url, init);
}

async function writeWebResponse(res: ServerResponse, response: Response): Promise<void> {
  res.statusCode = response.status;
  const setCookies = response.headers.getSetCookie();
  response.headers.forEach((value, key) => {
    if (key.toLowerCase() === 'set-cookie') return;
    res.setHeader(key, value);
  });
  if (setCookies.length > 0) res.setHeader('set-cookie', setCookies);
  const buf = Buffer.from(await response.arrayBuffer());
  res.end(buf);
}

export function netlifyFunctionsShim(): Plugin {
  return {
    name: 'backed-netlify-functions-shim',
    apply: 'serve',
    configureServer(server: ViteDevServer) {
      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url ?? '';
        const isCallbackRoute = rawUrl.split('?')[0] === CALLBACK_ROUTE;
        if (!rawUrl.startsWith(PREFIX) && !isCallbackRoute) return next();
        const name = isCallbackRoute ? CALLBACK_FUNCTION : rawUrl.slice(PREFIX.length).split('?')[0].split('/')[0];
        if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(name) || name.startsWith('_')) {
          return jsonResponse(res, 404, { error: { code: 'NOT_FOUND', message: `No function named "${name}"` } });
        }
        try {
          let mod: Record<string, unknown>;
          try {
            mod = await server.ssrLoadModule(`/netlify/functions/${name}.ts`);
          } catch (loadErr) {
            const code = (loadErr as { code?: string }).code;
            const msg = loadErr instanceof Error ? loadErr.message : String(loadErr);
            if (code === 'ENOENT' || /Failed to load url|Cannot find module|does not exist/i.test(msg)) {
              return jsonResponse(res, 404, { error: { code: 'NOT_FOUND', message: `No function named "${name}"` } });
            }
            throw loadErr;
          }
          const handler = mod.default;
          if (typeof handler !== 'function') {
            return jsonResponse(res, 404, { error: { code: 'NOT_FOUND', message: `Function "${name}" has no default export` } });
          }
          const response: Response = await (handler as (r: Request) => Promise<Response>)(await toWebRequest(req));
          await writeWebResponse(res, response);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          console.error(`[functions-shim] ${name} failed:`, err);
          if (!res.headersSent) jsonResponse(res, 500, { error: { code: 'SHIM_ERROR', message } });
          else res.end();
        }
      });
    },
  };
}
