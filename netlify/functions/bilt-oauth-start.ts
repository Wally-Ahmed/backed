// GET bilt-oauth-start?returnTo=/path -> { url, mode }
// Starts the sign-in. Bilt publishes no member sign-in, so the adapter sends
// the browser to the labeled demo stub page in every mode.
import { randomBytes } from 'node:crypto';
import type { OAuthStartResponse } from '../../shared/types';
import { getBiltAdapter } from './_lib/bilt/adapter';
import { failure, methodNotAllowed } from './_lib/bilt/fn';
import { safeReturnTo } from './_lib/bilt/util';
import { json, sessionIdFrom } from './_lib/http';
import { withState } from './_lib/store/index';

export default async function handler(req: Request): Promise<Response> {
  try {
    const sessionId = sessionIdFrom(req);
    if (req.method !== 'GET') return methodNotAllowed(['GET']);
    const url = new URL(req.url);
    // Only a same-origin relative path is kept; anything else becomes '/'.
    const returnTo = safeReturnTo(url.searchParams.get('returnTo'));
    const adapter = getBiltAdapter();
    const nonce = randomBytes(16).toString('hex');

    await withState(sessionId, (state) => ({
      state: { ...state, auth: { ...state.auth, pendingState: nonce, returnTo } },
      result: null,
    }));

    // The callback is a browser navigation without our header, so the session
    // id travels inside `state`, next to the single-use nonce.
    const { url: signInUrl } = await adapter.beginSignIn({ origin: url.origin, state: `${sessionId}.${nonce}` });
    const body: OAuthStartResponse = { url: signInUrl, mode: adapter.mode };
    return json(body);
  } catch (err) {
    return failure(err);
  }
}
