// The OAuth 2.1 authorization-code + PKCE (S256) steps of the Member MCP
// sign-in. Every endpoint and the client id are the guide's (constants.ts).
// The client is public: there is no secret anywhere.
import { MCP_AUTHORIZATION_ENDPOINT, MCP_CLIENT_ID, mcpResource, mcpScope, type McpEnv } from './constants';
import { isRecord, postTokenForm, type FormResult } from './transport';

/**
 * Fixed reasons a live sign-in can fail with. They are the only words that
 * ever reach the redirect; nothing the authorization server sends is echoed.
 */
export const SIGNIN_REASONS = [
  'access_denied',
  'invalid_scope',
  'invalid_target',
  'invalid_request',
  'client_rejected',
  'provider_unavailable',
  'provider_error',
  'issuer_mismatch',
  'signin_expired',
  'code_rejected',
  'token_failed',
] as const;
export type SignInReason = (typeof SIGNIN_REASONS)[number];

export class SignInError extends Error {
  readonly reason: SignInReason;
  constructor(reason: SignInReason) {
    super(`Bilt sign-in failed (${reason}).`);
    this.name = 'SignInError';
    this.reason = reason;
  }
}

/** The reason carried by a SignInError (also one loaded twice by a dev reload), or null. */
export function signInReasonOf(err: unknown): SignInReason | null {
  if (typeof err !== 'object' || err === null || (err as { name?: unknown }).name !== 'SignInError') return null;
  const reason = (err as { reason?: unknown }).reason;
  return typeof reason === 'string' && (SIGNIN_REASONS as readonly string[]).includes(reason) ? (reason as SignInReason) : null;
}

/** RFC 6749 error codes, from the authorize redirect or the token endpoint, to our fixed reasons. */
function reasonForOAuthError(code: unknown, fallback: SignInReason): SignInReason {
  switch (code) {
    case 'access_denied':
      return 'access_denied';
    case 'invalid_scope':
      return 'invalid_scope';
    case 'invalid_target':
      return 'invalid_target';
    case 'invalid_request':
      return 'invalid_request';
    case 'invalid_client':
    case 'unauthorized_client':
      return 'client_rejected';
    case 'invalid_grant':
      return 'code_rejected';
    case 'server_error':
    case 'temporarily_unavailable':
      return 'provider_unavailable';
    default:
      return fallback;
  }
}

/** The fixed reason for an `error` parameter on the callback. */
export function reasonForAuthorizeError(code: unknown): SignInReason {
  return reasonForOAuthError(code, 'provider_error');
}

export function buildAuthorizeUrl(env: McpEnv, ctx: { redirectUri: string; state: string; challenge: string }): string {
  const url = new URL(MCP_AUTHORIZATION_ENDPOINT);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', MCP_CLIENT_ID);
  url.searchParams.set('redirect_uri', ctx.redirectUri);
  const scope = mcpScope(env);
  if (scope !== null) url.searchParams.set('scope', scope);
  const resource = mcpResource(env);
  if (resource !== null) url.searchParams.set('resource', resource);
  url.searchParams.set('code_challenge', ctx.challenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('state', ctx.state);
  return url.toString();
}

/** What the token endpoint returned. Lives only in local variables of the callback. */
export interface TokenSet {
  accessToken: string;
  /** Present only when the server issued one; read for `given_name` and dropped. */
  idToken: string | null;
  /** The NAMES of the fields in the token response, for the diagnostics file. */
  fieldNames: string[];
}

/**
 * Exchanges the code at the guide's token endpoint (public client: `client_id`
 * in the body, no secret). A refresh token, if one comes back, is not even
 * read: signing in again is the refresh.
 */
export async function exchangeCode(env: McpEnv, ctx: { code: string; redirectUri: string; verifier: string }): Promise<TokenSet> {
  const form = new URLSearchParams();
  form.set('grant_type', 'authorization_code');
  form.set('code', ctx.code);
  form.set('redirect_uri', ctx.redirectUri);
  form.set('client_id', MCP_CLIENT_ID);
  form.set('code_verifier', ctx.verifier);
  const resource = mcpResource(env);
  if (resource !== null) form.set('resource', resource);

  let res: FormResult;
  try {
    res = await postTokenForm(form);
  } catch {
    throw new SignInError('token_failed');
  }
  const body = isRecord(res.body) ? res.body : null;
  if (!res.ok) throw new SignInError(reasonForOAuthError(body?.error, 'token_failed'));
  const accessToken = body?.access_token;
  if (typeof accessToken !== 'string' || accessToken.length === 0) throw new SignInError('token_failed');
  const tokenType = body?.token_type;
  if (typeof tokenType === 'string' && tokenType.toLowerCase() !== 'bearer') throw new SignInError('token_failed');
  return {
    accessToken,
    idToken: typeof body?.id_token === 'string' && body.id_token.length > 0 ? body.id_token : null,
    fieldNames: Object.keys(body ?? {})
      .filter((k) => /^[A-Za-z_][A-Za-z0-9_-]{0,48}$/.test(k))
      .slice(0, 40),
  };
}
