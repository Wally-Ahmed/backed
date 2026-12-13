// Small pure helpers shared by the Bilt functions. No I/O, no env.
import { createHash, timingSafeEqual } from 'node:crypto';

/** Demo session id format fixed by BUILD-PLAN.md "Demo session". */
export const SESSION_ID_RE = /^[A-Za-z0-9-]{8,64}$/;
/** Our sign-in nonce: 32 hex characters (16 random bytes). */
export const NONCE_RE = /^[0-9a-f]{32}$/;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Constant-time string comparison. Hashing first makes the lengths equal. */
export function constantTimeEqual(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a, 'utf8').digest();
  const hb = createHash('sha256').update(b, 'utf8').digest();
  return timingSafeEqual(ha, hb) && a.length === b.length;
}

const BASE = 'http://backed.invalid';

/**
 * Returns `input` as a same-origin relative path (path + query + hash), or '/'
 * when it is anything else. Rejects: not starting with one '/', '//', any
 * backslash, whitespace or control character (browsers drop tabs and newlines
 * inside URLs, which would turn "/\t/host" into "//host").
 */
export function safeReturnTo(input: unknown): string {
  if (typeof input !== 'string' || input.length === 0 || input.length > 512) return '/';
  if (!input.startsWith('/') || input.startsWith('//')) return '/';
  // eslint-disable-next-line no-control-regex
  if (/[\\\s\u0000-\u001f\u007f]/.test(input)) return '/';
  let parsed: URL;
  try {
    parsed = new URL(input, BASE);
  } catch {
    return '/';
  }
  if (parsed.origin !== BASE) return '/';
  const out = parsed.pathname + parsed.search + parsed.hash;
  if (!out.startsWith('/') || out.startsWith('//')) return '/';
  return out;
}

/** Adds query parameters to a same-origin relative path, keeping its own query and hash. */
export function withQuery(path: string, params: Record<string, string>): string {
  const parsed = new URL(safeReturnTo(path), BASE);
  for (const [key, value] of Object.entries(params)) parsed.searchParams.set(key, value);
  return parsed.pathname + parsed.search + parsed.hash;
}

/**
 * The sign-in `state` is the nonce alone: exactly 32 hex characters. It never
 * carries the demo session id (the old `<sessionId>.<nonce>` form is refused);
 * the server finds the session with `takeSignInSession` (signin-state.ts).
 */
export function parseSignInState(state: unknown): { nonce: string } | null {
  if (typeof state !== 'string' || !NONCE_RE.test(state)) return null;
  return { nonce: state };
}

/** The same-origin path (+query) of `url`, or '/' when it is on another origin or unparsable. */
export function sameOriginPath(url: string, origin: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.origin !== new URL(origin).origin) return '/';
    return safeReturnTo(parsed.pathname + parsed.search);
  } catch {
    return '/';
  }
}
