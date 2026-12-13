// Test helpers for the Member MCP sign-in. No network: the global fetch and the
// MCP-layer fetch both throw unless a test installs the mock below. Every token,
// code and name here is made up at test time; nothing is a real value.
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, vi } from 'vitest';
import { MCP_ENDPOINT, MCP_TOKEN_ENDPOINT } from '../../../netlify/functions/_lib/bilt/mcp/constants';
import { resetPkceForTests } from '../../../netlify/functions/_lib/bilt/mcp/pkce';
import { setMcpFetchForTests, setMcpTimeoutForTests } from '../../../netlify/functions/_lib/bilt/mcp/transport';
import { createMemoryStore, setStoreForTests, withState } from '../../../netlify/functions/_lib/store/index';
import type { Store } from '../../../netlify/functions/_lib/store/index';
import type { DemoState } from '../../../shared/types';

export type Handler = (req: Request) => Promise<Response>;

export const LIVE_ORIGIN = 'http://localhost:45454';
export const LIVE_ORIGIN_IP = 'http://127.0.0.1:45454';
export const OTHER_ORIGIN = 'http://localhost:5283';
export const SESSION = 'mcp-test-session-0001';
export const PANTRY = 'christopher-street-pantry';

const ENV_VARS = [
  'BILT_MODE',
  'BILT_TOKEN_URL',
  'BILT_API_BASE_URL',
  'BILT_CHECKOUT_HOST',
  'BILT_CLIENT_ID',
  'BILT_CLIENT_SECRET',
  'BILT_WEBHOOK_PUBLIC_KEY',
  'BILT_REDIRECT_BASE_URL',
  'BILT_INTEGRATOR_CUSTOMER_ID',
  'BILT_MEMBER_SIGNIN',
  'BILT_MCP_SCOPE',
  'BILT_MCP_RESOURCE',
  'BILT_MCP_MEMBER_TOOL',
  'BILT_MCP_DEBUG',
];

export interface Recording {
  /** Every value ever written to the store, in order. */
  writes: string[];
  /** Everything printed with console.log / info / warn / error. */
  console: string[];
  /** The data directory for this test (diagnostics file goes here). */
  dataDir: string;
}

export let rec: Recording;

/** Call once per test file: isolates store, env, fetch, PKCE memory, console and the data directory. */
export function installMcpIsolation(): void {
  beforeEach(async () => {
    const inner = createMemoryStore();
    const writes: string[] = [];
    const store: Store = {
      get: (key) => inner.get(key),
      async set(key, value) {
        writes.push(`${key}=${value}`);
        await inner.set(key, value);
      },
      delete: (key) => inner.delete(key),
    };
    setStoreForTests(store);
    const dataDir = await mkdtemp(path.join(tmpdir(), 'backed-mcp-test-'));
    for (const name of ENV_VARS) vi.stubEnv(name, '');
    vi.stubEnv('BACKED_DATA_DIR', dataDir);
    const noNetwork = () => {
      throw new Error('network access is not allowed in tests');
    };
    vi.stubGlobal('fetch', noNetwork);
    setMcpFetchForTests(noNetwork);
    resetPkceForTests();
    const lines: string[] = [];
    for (const level of ['log', 'info', 'warn', 'error'] as const) {
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
        lines.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
      });
    }
    rec = { writes, console: lines, dataDir };
  });
  afterEach(async () => {
    setStoreForTests(null);
    setMcpFetchForTests(null);
    setMcpTimeoutForTests(null);
    resetPkceForTests();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    await rm(rec.dataDir, { recursive: true, force: true });
  });
}

export function useLiveEnv(extra: Record<string, string> = {}): void {
  vi.stubEnv('BILT_MEMBER_SIGNIN', 'mcp');
  for (const [name, value] of Object.entries(extra)) vi.stubEnv(name, value);
}

export interface CallOptions {
  origin?: string;
  /** Path of the request. Default: the function path. */
  path?: string;
  query?: string;
  method?: string;
  body?: unknown;
  session?: string | null;
}

export async function call(handler: Handler, opts: CallOptions = {}): Promise<{ status: number; body: any; text: string; headers: Headers }> {
  const headers = new Headers();
  const session = opts.session === undefined ? SESSION : opts.session;
  if (session !== null) headers.set('x-backed-demo-session', session);
  const init: RequestInit = { method: opts.method ?? 'GET', headers };
  if (opts.body !== undefined) {
    headers.set('content-type', 'application/json');
    init.body = JSON.stringify(opts.body);
  }
  const res = await handler(new Request(`${opts.origin ?? LIVE_ORIGIN}${opts.path ?? '/.netlify/functions/x'}${opts.query ?? ''}`, init));
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  return { status: res.status, body, text, headers: res.headers };
}

export function readState(session = SESSION): Promise<DemoState> {
  return withState(session, (state) => ({ state, result: structuredClone(state) }));
}

export async function readDiagnostics(): Promise<{ text: string; json: any } | null> {
  try {
    const text = await readFile(path.join(rec.dataDir, 'mcp-diagnostics.json'), 'utf8');
    return { text, json: JSON.parse(text) };
  } catch {
    return null;
  }
}

// ---- fake tokens -------------------------------------------------------------

/** A JWT-shaped string with the given payload and a made-up signature. */
export function fakeJwt(payload: Record<string, unknown>): string {
  const part = (value: unknown) => Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
  return `${part({ alg: 'none', typ: 'JWT' })}.${part(payload)}.FAKEsignature${randomUUID().replace(/-/g, '')}`;
}

export interface FakeTokens {
  access: string;
  refresh: string;
  id?: string;
}

/** Recognisable, opaque (non-JWT) fake tokens. */
export function fakeTokens(): FakeTokens {
  return { access: `FAKE-ACCESS-${randomUUID()}`, refresh: `FAKE-REFRESH-${randomUUID()}` };
}

// ---- mock Bilt (token endpoint + MCP server) ---------------------------------

export interface McpCall {
  url: string;
  method: string;
  headers: Headers;
  body: string;
  /** JSON-RPC method of an MCP request ('' for DELETE and for the token endpoint). */
  rpc: string;
  /** Tool name of a tools/call. */
  tool: string;
}

export interface MockOptions {
  tokens?: FakeTokens;
  reply?: 'json' | 'sse';
  /** Replaces the token endpoint's answer. */
  tokenResponse?: (form: URLSearchParams) => Response;
  tools?: unknown[];
  /** A second tools/list page (the first page then returns a cursor). */
  toolsPage2?: unknown[];
  /** tools/call results by tool name. A missing tool answers a JSON-RPC error. */
  results?: Record<string, unknown>;
  /** HTTP status for `initialize` (default 200). */
  initStatus?: number;
  sessionId?: string | null;
  protocolVersion?: string;
}

export interface Mock {
  calls: McpCall[];
  tokens: FakeTokens;
  /** The form of each token request. */
  tokenForms: URLSearchParams[];
  rpcs(): string[];
  toolCalls(): string[];
  /** How many tools/list + tools/call requests were made. */
  budgetUsed(): number;
}

export const MOCK_SESSION_ID = 'mock-mcp-session-1';

function rpcResponse(reply: 'json' | 'sse', message: unknown, headers: Record<string, string>): Response {
  if (reply === 'json') {
    return new Response(JSON.stringify(message), { status: 200, headers: { 'content-type': 'application/json', ...headers } });
  }
  // An unrelated server message first, CRLF line ends, a comment line, and the answer split over two data lines.
  const notice = JSON.stringify({ jsonrpc: '2.0', method: 'notifications/message', params: { level: 'info' } });
  const safe = `event: message\r\ndata: ${notice}\r\n\r\n: comment\r\nevent: message\r\ndata: ${splitAtComma(JSON.stringify(message))}\r\n\r\n`;
  return new Response(safe, { status: 200, headers: { 'content-type': 'text/event-stream', ...headers } });
}

/** Splits JSON text across two SSE data lines after the first comma outside a string (a newline there is legal JSON whitespace). */
function splitAtComma(json: string): string {
  let inString = false;
  for (let i = 0; i < json.length; i += 1) {
    const ch = json[i];
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === '"') inString = !inString;
    if (ch === ',' && !inString) return `${json.slice(0, i + 1)}\r\ndata: ${json.slice(i + 1)}`;
  }
  return json;
}

/** Installs the mock for the MCP-layer fetch and records every call. */
export function mockBilt(opts: MockOptions = {}): Mock {
  const tokens = opts.tokens ?? fakeTokens();
  const reply = opts.reply ?? 'json';
  const calls: McpCall[] = [];
  const tokenForms: URLSearchParams[] = [];
  const sessionId = opts.sessionId === undefined ? MOCK_SESSION_ID : opts.sessionId;

  setMcpFetchForTests(async (url, init) => {
    const method = (init.method ?? 'GET').toUpperCase();
    const body = typeof init.body === 'string' ? init.body : '';
    const headers = new Headers(init.headers);
    const record: McpCall = { url, method, headers, body, rpc: '', tool: '' };
    calls.push(record);

    if (url === MCP_TOKEN_ENDPOINT) {
      const form = new URLSearchParams(body);
      tokenForms.push(form);
      if (opts.tokenResponse) return opts.tokenResponse(form);
      const answer: Record<string, unknown> = { access_token: tokens.access, token_type: 'Bearer', expires_in: 900, refresh_token: tokens.refresh };
      if (tokens.id) answer.id_token = tokens.id;
      return new Response(JSON.stringify(answer), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url !== MCP_ENDPOINT) throw new Error('the mock was asked for a URL that is not in the guide');
    if (method === 'DELETE') return new Response(null, { status: 204 });

    const message = JSON.parse(body) as { id?: number; method: string; params?: { name?: string; cursor?: string } };
    record.rpc = message.method;
    const ok = (result: unknown, extra: Record<string, string> = {}) => rpcResponse(reply, { jsonrpc: '2.0', id: message.id, result }, extra);
    switch (message.method) {
      case 'initialize': {
        if (opts.initStatus && opts.initStatus !== 200) return new Response('', { status: opts.initStatus });
        return ok(
          { protocolVersion: opts.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'mock', version: '0' } },
          sessionId ? { 'mcp-session-id': sessionId } : {},
        );
      }
      case 'notifications/initialized':
        return new Response(null, { status: 202 });
      case 'tools/list': {
        if (message.params?.cursor === 'page-2') return ok({ tools: opts.toolsPage2 ?? [] });
        return ok(opts.toolsPage2 ? { tools: opts.tools ?? [], nextCursor: 'page-2' } : { tools: opts.tools ?? [] });
      }
      case 'tools/call': {
        const name = message.params?.name ?? '';
        record.tool = name;
        const result = opts.results?.[name];
        if (result === undefined) return rpcResponse(reply, { jsonrpc: '2.0', id: message.id, error: { code: -32602, message: 'Unknown tool' } }, {});
        return ok(result);
      }
      default:
        return rpcResponse(reply, { jsonrpc: '2.0', id: message.id, error: { code: -32601, message: 'Method not found' } }, {});
    }
  });

  return {
    calls,
    tokens,
    tokenForms,
    rpcs: () => calls.filter((c) => c.url === MCP_ENDPOINT).map((c) => c.rpc || c.method),
    toolCalls: () => calls.filter((c) => c.rpc === 'tools/call').map((c) => c.tool),
    budgetUsed: () => calls.filter((c) => c.rpc === 'tools/call' || c.rpc === 'tools/list').length,
  };
}

// ---- tool fixtures -----------------------------------------------------------

export function tool(name: string, description: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { name, description, inputSchema: { type: 'object', properties: {} }, ...extra };
}

/** The seven tool names Bilt's docs publish, with made-up schemas. */
export function publishedTools(): Record<string, unknown>[] {
  const needs = (props: string[]) => ({ inputSchema: { type: 'object', properties: Object.fromEntries(props.map((p) => [p, { type: 'string' }])), required: props } });
  return [
    tool('make_reservation', 'Books a restaurant reservation', needs(['restaurant_id'])),
    tool('cancel_dining_reservation', 'Cancels a restaurant reservation', needs(['reservation_id'])),
    tool('book_fitness_class', 'Books a fitness class with points or a fitness credit', needs(['class_id'])),
    tool('cancel_fitness_classes_booking', 'Cancels a fitness class booking', needs(['booking_id'])),
    tool('freeze_bilt_card', 'Locks a Bilt Card'),
    tool('unfreeze_bilt_card', 'Unlocks a Bilt Card'),
    tool('get_offers', 'Cardholder benefits and Rent Day offers and links'),
  ];
}

export function textResult(value: unknown): Record<string, unknown> {
  return { content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) }], isError: false };
}
