// GET bilt-oauth-start?returnTo=/path -> { url, mode, signIn }
// Starts the sign-in. `url` is where the browser goes next:
// - the labeled demo stub page (the default, in every checkout mode), or
// - Bilt's own sign-in page, only when the live Member MCP sign-in is on for
//   this request's origin (see _lib/bilt/mcp/provider.ts).
// `mode` describes the checkout, as before. `signIn` says which sign-in this is.
import { randomBytes } from 'node:crypto';
import type { OAuthStartResponse } from '../../shared/types';
import { getBiltAdapter, getSignInProvider, type SignInKind } from './_lib/bilt/adapter';
import { failure, methodNotAllowed } from './_lib/bilt/fn';
import { forgetSignInSession, rememberSignInSession } from './_lib/bilt/signin-state';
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
    const provider = getSignInProvider(process.env, url.origin);
    const nonce = randomBytes(16).toString('hex');

    // The session keeps the nonce; a store entry keyed by the nonce points back
    // at the session. Only the nonce goes into `state`, so the session id never
    // reaches the sign-in page's URL (for a live sign-in, Bilt's authorize URL).
    const previous = await withState(sessionId, (state) => ({
      state: { ...state, auth: { ...state.auth, pendingState: nonce, returnTo } },
      result: state.auth.pendingState,
    }));
    await forgetSignInSession(previous);
    await rememberSignInSession(nonce, sessionId);

    let signInUrl: string;
    try {
      ({ url: signInUrl } = await provider.beginSignIn({ origin: url.origin, state: nonce }));
    } catch (err) {
      await forgetSignInSession(nonce);
      throw err;
    }
    const body: OAuthStartResponse & { signIn: SignInKind } = { url: signInUrl, mode: adapter.mode, signIn: provider.kind };
    return json(body);
  } catch (err) {
    return failure(err);
  }
}
