// Every Bilt value the Member MCP sign-in uses, in one place, with its source.
//
// "Guide" = docs/bilt-track-guide-redacted.md, section "Bilt MCP setup" (the
// settings table). Hosts, client id, endpoints and redirect URIs come ONLY from
// there. Scope and resource come from Bilt's public MCP metadata as recorded in
// docs/bilt/MCP-NOTES.md section 3; they are the two values not printed in the
// guide, so each can be overridden by an environment variable.
export type McpEnv = Record<string, string | undefined>;

/** Guide: "MCP endpoint". The access token is sent to this URL and nowhere else. */
export const MCP_ENDPOINT = 'https://mcp.bilt.com/mcp';
/** Guide: "Client ID ... (public client, no secret)". */
export const MCP_CLIENT_ID = 'hackathon-connector';
/** Guide: "Authorization endpoint". */
export const MCP_AUTHORIZATION_ENDPOINT = 'https://www.bilt.com/realms/BILT/protocol/openid-connect/auth';
/** Guide: "Token endpoint". */
export const MCP_TOKEN_ENDPOINT = 'https://www.bilt.com/realms/BILT/protocol/openid-connect/token';
/**
 * Guide: "Redirect URIs (exact match) http://localhost:45454/callback or
 * http://127.0.0.1:45454/callback". The live sign-in exists only for a request
 * on one of these two origins.
 */
export const MCP_REDIRECT_ORIGINS: readonly string[] = ['http://localhost:45454', 'http://127.0.0.1:45454'];
export const MCP_REDIRECT_PATH = '/callback';
/**
 * The issuer of the guide's realm: the guide's two endpoints with
 * `/protocol/openid-connect/...` removed. Only compared against an `iss`
 * callback parameter when the server sends one; never fetched.
 */
export const MCP_ISSUER = 'https://www.bilt.com/realms/BILT';

/** MCP-NOTES.md section 3: `scopes_supported` of the protected resource. Override: BILT_MCP_SCOPE. */
export const DEFAULT_MCP_SCOPE = 'member:account:manage';
/** MCP-NOTES.md section 3: `resource` of the protected resource (RFC 8707). Override: BILT_MCP_RESOURCE. */
export const DEFAULT_MCP_RESOURCE = 'https://mcp.bilt.com/mcp';

/** Guide, "Rules of the road": 60 tool calls per minute. We stay far below it. */
export const MCP_CALL_BUDGET = 4;
/**
 * Hard ceiling on EVERY HTTP request one sign-in may send to the MCP server:
 * `initialize`, `notifications/initialized`, the budgeted `tools/list` and
 * `tools/call` requests, and the closing DELETE. Nothing can raise it.
 */
export const MCP_MAX_REQUESTS = MCP_CALL_BUDGET + 3;
/** What we ask for in `initialize` (MCP-NOTES.md section 4). The server's answer is what gets used. */
export const MCP_PROTOCOL_VERSION = '2025-06-18';

export const SIGNIN_ENV = 'BILT_MEMBER_SIGNIN';
export const SIGNIN_ENV_VALUE = 'mcp';

/** True only for the guide's two redirect origins, compared exactly. */
export function isMcpRedirectOrigin(origin: unknown): boolean {
  return typeof origin === 'string' && MCP_REDIRECT_ORIGINS.includes(origin);
}

/** The live sign-in is on only with BILT_MEMBER_SIGNIN=mcp AND one of the guide's two origins. */
export function liveSignInEnabled(env: McpEnv, origin: unknown): boolean {
  return (env[SIGNIN_ENV] ?? '').trim() === SIGNIN_ENV_VALUE && isMcpRedirectOrigin(origin);
}

// RFC 6749 section 3.3: scope tokens are %x21 / %x23-5B / %x5D-7E, space separated.
const SCOPE_RE = /^[\x21\x23-\x5B\x5D-\x7E]+( [\x21\x23-\x5B\x5D-\x7E]+)*$/;

function overrideOf(env: McpEnv, name: string): string | undefined {
  const value = env[name];
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

/**
 * The `scope` to request, or null to leave the parameter out (override value
 * `none`). An override that is not a valid scope string is ignored.
 */
export function mcpScope(env: McpEnv): string | null {
  const override = overrideOf(env, 'BILT_MCP_SCOPE');
  if (override === undefined) return DEFAULT_MCP_SCOPE;
  if (override === 'none') return null;
  return override.length <= 200 && SCOPE_RE.test(override) ? override : DEFAULT_MCP_SCOPE;
}

/**
 * The `resource` parameter to send, or null to leave it out (override value
 * `none`). It only changes that parameter: requests always go to MCP_ENDPOINT.
 * An override that is not an absolute https URL without a fragment is ignored.
 */
export function mcpResource(env: McpEnv): string | null {
  const override = overrideOf(env, 'BILT_MCP_RESOURCE');
  if (override === undefined) return DEFAULT_MCP_RESOURCE;
  if (override === 'none') return null;
  try {
    const parsed = new URL(override);
    if (parsed.protocol === 'https:' && parsed.hash === '' && parsed.username === '' && parsed.password === '' && override.length <= 300) {
      return override;
    }
  } catch {
    // fall through to the default
  }
  return DEFAULT_MCP_RESOURCE;
}
