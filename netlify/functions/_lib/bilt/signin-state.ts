// Which demo session a sign-in belongs to, kept on the server.
//
// The `state` value that goes to the sign-in page (the demo stub, or Bilt's
// authorize URL) is the single-use nonce ALONE. The demo session id is a
// bearer value for that session's data, so it never leaves this server inside
// a URL. The callback is a browser navigation without our session header, so
// it finds the session here: one store entry per pending sign-in, keyed by the
// nonce, taken once, valid for 10 minutes (the same as the PKCE verifier).
//
// The entry is only a pointer. The authority is still `auth.pendingState` in
// the session itself: the callback checks the nonce against it, and uses it
// up, in one serialised step.
import { getStore } from '../store/index';
import { NONCE_RE, SESSION_ID_RE } from './util';

export const SIGNIN_STATE_TTL_MS = 10 * 60 * 1000;

/** Store key of the pending sign-in for this nonce. */
export function signInStateKey(nonce: string): string {
  return `signin-state/${nonce}`;
}

/** Remembers which session started the sign-in with this nonce. */
export async function rememberSignInSession(nonce: string, sessionId: string, now: number = Date.now()): Promise<void> {
  if (!NONCE_RE.test(nonce) || !SESSION_ID_RE.test(sessionId)) throw new Error('Bad sign-in state');
  await getStore().set(signInStateKey(nonce), JSON.stringify({ sessionId, expiresAt: now + SIGNIN_STATE_TTL_MS }));
}

/** Single use: the entry is removed whether or not it is still valid. Null when missing, expired or malformed. */
export async function takeSignInSession(nonce: string, now: number = Date.now()): Promise<string | null> {
  if (!NONCE_RE.test(nonce)) return null;
  const store = getStore();
  const key = signInStateKey(nonce);
  const raw = await store.get(key);
  if (raw === null) return null;
  await store.delete(key);
  let entry: unknown;
  try {
    entry = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof entry !== 'object' || entry === null) return null;
  const { sessionId, expiresAt } = entry as { sessionId?: unknown; expiresAt?: unknown };
  if (typeof sessionId !== 'string' || !SESSION_ID_RE.test(sessionId)) return null;
  if (typeof expiresAt !== 'number' || !Number.isFinite(expiresAt) || expiresAt <= now) return null;
  return sessionId;
}

/** Drops a pending sign-in that will never be used (a newer one replaced it, or the start failed). Never throws. */
export async function forgetSignInSession(nonce: unknown): Promise<void> {
  if (typeof nonce !== 'string' || !NONCE_RE.test(nonce)) return;
  try {
    await getStore().delete(signInStateKey(nonce));
  } catch {
    // Best effort: a leftover entry expires and cannot be used without the session's own pending nonce.
  }
}
