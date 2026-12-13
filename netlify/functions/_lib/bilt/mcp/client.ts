// A minimal MCP client over Streamable HTTP, following the sequence in
// docs/bilt/MCP-NOTES.md section 4 (which is the MCP spec's, not Bilt's):
// initialize, notifications/initialized, tools/list, tools/call, DELETE.
//
// It can do exactly three things after the handshake: list tools, call one
// tool with NO arguments, and end the session. `tools/list` and `tools/call`
// share one budget (MCP_CALL_BUDGET) and nothing is retried. On top of that,
// every HTTP request of the session (handshake and DELETE included) counts
// against one hard ceiling (MCP_MAX_REQUESTS).
import { MCP_CALL_BUDGET, MCP_MAX_REQUESTS, MCP_PROTOCOL_VERSION } from './constants';
import { nameIsDenied } from './select';
import { isRecord, mcpRequest, REQUEST_TIMEOUT_MS, TransportError, type McpHttpResult } from './transport';

export type McpFailure =
  | 'unauthorized'
  | 'forbidden'
  | 'session_expired'
  | 'rate_limited'
  | 'http_error'
  | 'rpc_error'
  | 'bad_response'
  | 'timeout'
  | 'network'
  | 'too_large'
  | 'blocked_url'
  | 'budget'
  | 'deadline'
  | 'denied_tool'
  | 'bad_token';

export class McpError extends Error {
  readonly code: McpFailure;
  constructor(code: McpFailure) {
    super(`Bilt Member MCP request failed (${code}).`);
    this.name = 'McpError';
    this.code = code;
  }
}

/** The whole MCP part of one sign-in must finish inside this. */
export const MCP_DEADLINE_MS = 25_000;
const DELETE_TIMEOUT_MS = 3_000;

// A bearer token or session id goes into a header: visible ASCII only.
const HEADER_SAFE_RE = /^[\x21-\x7E]+$/;
const VERSION_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface McpSession {
  /** The protocol version the server answered with, when it looks like one. */
  readonly protocolVersion: string | null;
  /** One page of `tools/list`. Counts against the budget. */
  listTools(cursor?: string): Promise<{ tools: unknown; nextCursor: string | null }>;
  /** `tools/call` with no arguments. Counts against the budget. A hard-denied name is refused here too. */
  callTool(name: string): Promise<Record<string, unknown>>;
  /** How many `tools/list` + `tools/call` requests were sent. */
  callsUsed(): number;
  /** How many HTTP requests of any kind this session sent (never more than MCP_MAX_REQUESTS). */
  requestsSent(): number;
  /** Ends the session (DELETE). Never throws. */
  close(): Promise<void>;
}

export async function openMcpSession(accessToken: string, now: () => number = Date.now): Promise<McpSession> {
  if (typeof accessToken !== 'string' || accessToken.length === 0 || accessToken.length > 16_384 || !HEADER_SAFE_RE.test(accessToken)) {
    throw new McpError('bad_token');
  }
  const deadline = now() + MCP_DEADLINE_MS;
  let sessionId: string | null = null;
  let negotiated: string | null = null;
  let nextId = 1;
  let used = 0;
  let sent = 0;
  let closed = false;

  // Every request to the MCP server goes through here, so the ceiling holds
  // for the handshake, the tool requests and the DELETE alike.
  const send = (method: 'POST' | 'DELETE', body: Record<string, unknown> | undefined, id: number | null, timeoutMs: number): Promise<McpHttpResult> => {
    if (sent >= MCP_MAX_REQUESTS) return Promise.reject(new McpError('budget'));
    sent += 1;
    return mcpRequest(method, headers(), body, id, timeoutMs);
  };

  const headers = (): Record<string, string> => {
    const h: Record<string, string> = {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
    };
    if (sessionId) h['mcp-session-id'] = sessionId;
    if (negotiated) h['mcp-protocol-version'] = negotiated;
    return h;
  };

  const exchange = async (method: string, params: Record<string, unknown> | undefined, expectAnswer: boolean): Promise<unknown> => {
    const left = deadline - now();
    if (left <= 0) throw new McpError('deadline');
    const id = expectAnswer ? nextId++ : null;
    const body: Record<string, unknown> = { jsonrpc: '2.0', method };
    if (id !== null) body.id = id;
    if (params !== undefined) body.params = params;
    let res: McpHttpResult;
    try {
      res = await send('POST', body, id, Math.min(REQUEST_TIMEOUT_MS, left));
    } catch (err) {
      if (err instanceof McpError) throw err;
      throw new McpError(err instanceof TransportError ? err.code : 'network');
    }
    if (res.status === 401) throw new McpError('unauthorized');
    if (res.status === 403) throw new McpError('forbidden');
    if (res.status === 404 && sessionId) throw new McpError('session_expired');
    if (res.status === 429) throw new McpError('rate_limited');
    if (!res.ok) throw new McpError('http_error');
    if (method === 'initialize' && res.sessionId && res.sessionId.length <= 512 && HEADER_SAFE_RE.test(res.sessionId)) {
      sessionId = res.sessionId;
    }
    if (!expectAnswer) return null;
    if (!isRecord(res.message)) throw new McpError('bad_response');
    if ('error' in res.message && res.message.error !== undefined && res.message.error !== null) throw new McpError('rpc_error');
    if (!isRecord(res.message.result)) throw new McpError('bad_response');
    return res.message.result;
  };

  const counted = async (method: 'tools/list' | 'tools/call', params: Record<string, unknown> | undefined): Promise<Record<string, unknown>> => {
    if (closed) throw new McpError('session_expired');
    if (used >= MCP_CALL_BUDGET) throw new McpError('budget');
    used += 1;
    return (await exchange(method, params, true)) as Record<string, unknown>;
  };

  const init = (await exchange(
    'initialize',
    { protocolVersion: MCP_PROTOCOL_VERSION, capabilities: {}, clientInfo: { name: 'backed-demo', version: '1' } },
    true,
  )) as Record<string, unknown>;
  if (typeof init.protocolVersion === 'string' && VERSION_RE.test(init.protocolVersion)) negotiated = init.protocolVersion;

  const session: McpSession = {
    protocolVersion: negotiated,
    async listTools(cursor) {
      const result = await counted('tools/list', cursor ? { cursor } : undefined);
      const next = typeof result.nextCursor === 'string' && result.nextCursor.length > 0 && result.nextCursor.length <= 2048 ? result.nextCursor : null;
      return { tools: result.tools, nextCursor: next };
    },
    async callTool(name) {
      // Last line of defence: whatever the caller decided, a denied name is never sent.
      if (nameIsDenied(name)) throw new McpError('denied_tool');
      return counted('tools/call', { name, arguments: {} });
    },
    callsUsed: () => used,
    requestsSent: () => sent,
    async close() {
      if (closed) return;
      closed = true;
      if (!sessionId) return;
      try {
        await send('DELETE', undefined, null, DELETE_TIMEOUT_MS);
      } catch {
        // Ending the session is a courtesy; its failure changes nothing.
      }
    },
  };

  try {
    await exchange('notifications/initialized', undefined, false);
  } catch (err) {
    await session.close();
    throw err;
  }
  return session;
}
