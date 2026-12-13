// The single doorway for the Member MCP sign-in's outbound requests. One
// injectable fetch, so tests never touch the network. Two URLs exist here and
// no others: the guide's token endpoint and the guide's MCP endpoint. Nothing
// in this file logs, and its errors carry a fixed code only: no URL, header,
// body or token.
import { MCP_ENDPOINT, MCP_TOKEN_ENDPOINT } from './constants';

export type McpFetch = (input: string, init: RequestInit) => Promise<Response>;

export const REQUEST_TIMEOUT_MS = 10_000;
/** A tools list with schemas can be large; anything beyond this is refused. */
export const MAX_BODY_BYTES = 2 * 1024 * 1024;

export type TransportCode = 'timeout' | 'network' | 'too_large' | 'blocked_url';

export class TransportError extends Error {
  readonly code: TransportCode;
  constructor(code: TransportCode) {
    super(`Bilt request failed (${code}).`);
    this.name = 'TransportError';
    this.code = code;
  }
}

const realFetch: McpFetch = (input, init) => globalThis.fetch(input, init);
let fetchImpl: McpFetch = realFetch;
let timeoutOverride: number | null = null;

/** Tests only: replace the outbound fetch (null restores the real one). */
export function setMcpFetchForTests(fn: McpFetch | null): void {
  fetchImpl = fn ?? realFetch;
}

/** Tests only: shorten every request timeout (null restores the default). */
export function setMcpTimeoutForTests(ms: number | null): void {
  timeoutOverride = ms;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Sends one request and reads its answer inside one timeout. `redirect:
 * 'error'` so a bearer token or an authorization code is never re-sent to a
 * host the guide does not name.
 */
async function send<T>(url: string, init: RequestInit, timeoutMs: number, read: (res: Response) => Promise<T>): Promise<T> {
  if (url !== MCP_ENDPOINT && url !== MCP_TOKEN_ENDPOINT) throw new TransportError('blocked_url');
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  // The timeout is raced, not only signalled: the sign-in must end on time
  // even if the request does not react to the abort.
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => {
        controller.abort();
        reject(new TransportError('timeout'));
      },
      Math.max(1, timeoutOverride ?? timeoutMs),
    );
  });
  const work = (async () => read(await fetchImpl(url, { ...init, signal: controller.signal, redirect: 'error' })))();
  work.catch(() => undefined); // a late failure after the timeout is not an unhandled rejection
  try {
    return await Promise.race([work, timeout]);
  } catch (err) {
    if (err instanceof TransportError) throw err;
    // The underlying error is deliberately dropped: it can carry the URL.
    throw new TransportError(controller.signal.aborted ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
  }
}

async function readText(res: Response): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let out = '';
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => undefined);
      throw new TransportError('too_large');
    }
    out += decoder.decode(value, { stream: true });
  }
  return out + decoder.decode();
}

function parseJson(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/** The JSON-RPC answer to request `wantId` among the messages of one SSE event, or undefined. */
function matchInEvent(event: string, wantId: number): unknown {
  const data: string[] = [];
  for (const line of event.split('\n')) {
    if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
  }
  if (data.length === 0) return undefined;
  const parsed = parseJson(data.join('\n'));
  const messages = Array.isArray(parsed) ? parsed : [parsed];
  for (const message of messages) {
    if (isRecord(message) && message.id === wantId && ('result' in message || 'error' in message)) return message;
  }
  return undefined;
}

/**
 * Reads a `text/event-stream` answer event by event and stops at the message
 * whose id matches the request, so a stream the server leaves open does not
 * hold the sign-in until the timeout. Other messages are ignored.
 */
async function readEventStream(res: Response, wantId: number): Promise<unknown> {
  if (!res.body) return null;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let raw = '';
  let size = 0;
  let seen = 0;
  const scan = (final: boolean): unknown => {
    const events = raw.replace(/\r\n?/g, '\n').split('\n\n');
    const complete = final ? events.length : events.length - 1;
    for (; seen < complete; seen += 1) {
      const found = matchInEvent(events[seen], wantId);
      if (found !== undefined) return found;
    }
    return undefined;
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => undefined);
      throw new TransportError('too_large');
    }
    raw += decoder.decode(value, { stream: true });
    const found = scan(false);
    if (found !== undefined) {
      await reader.cancel().catch(() => undefined);
      return found;
    }
  }
  raw += decoder.decode();
  const found = scan(true);
  return found === undefined ? null : found;
}

export interface FormResult {
  status: number;
  ok: boolean;
  /** Parsed JSON body, or null. */
  body: unknown;
}

/** POSTs a form to the guide's token endpoint. */
export function postTokenForm(params: URLSearchParams, timeoutMs: number = REQUEST_TIMEOUT_MS): Promise<FormResult> {
  return send(
    MCP_TOKEN_ENDPOINT,
    {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: params.toString(),
    },
    timeoutMs,
    async (res) => ({ status: res.status, ok: res.ok, body: parseJson(await readText(res)) }),
  );
}

export interface McpHttpResult {
  status: number;
  ok: boolean;
  /** `Mcp-Session-Id` response header, when the server sent one. */
  sessionId: string | null;
  /** The JSON-RPC message answering `wantId` (or the JSON body), or null. */
  message: unknown;
}

/**
 * One request to the guide's MCP endpoint. Handles both reply forms of the
 * Streamable HTTP transport: `application/json` and `text/event-stream`.
 */
export function mcpRequest(
  method: 'POST' | 'DELETE',
  headers: Record<string, string>,
  body: unknown,
  wantId: number | null,
  timeoutMs: number = REQUEST_TIMEOUT_MS,
): Promise<McpHttpResult> {
  const init: RequestInit = { method, headers };
  if (body !== undefined) init.body = JSON.stringify(body);
  return send(MCP_ENDPOINT, init, timeoutMs, async (res) => {
    const sessionId = res.headers.get('mcp-session-id');
    const type = (res.headers.get('content-type') ?? '').toLowerCase();
    let message: unknown = null;
    if (wantId === null || !res.ok) {
      // A notification, a DELETE or an error answer: the body is not needed.
      await res.body?.cancel().catch(() => undefined);
    } else if (type.includes('text/event-stream')) {
      message = await readEventStream(res, wantId);
    } else {
      const parsed = parseJson(await readText(res));
      const messages = Array.isArray(parsed) ? parsed : [parsed];
      message = messages.find((m) => isRecord(m) && m.id === wantId) ?? null;
    }
    return { status: res.status, ok: res.ok, sessionId, message };
  });
}
