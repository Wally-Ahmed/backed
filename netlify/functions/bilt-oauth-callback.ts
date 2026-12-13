// GET bilt-oauth-callback?state=<sessionId>.<nonce>&... -> 302
// A browser navigation (no session header). The session is named inside
// `state`; the nonce must match the one `bilt-oauth-start` stored, once.
// The redirect target is always a stored, validated same-origin path plus
// fixed words: nothing from the query string is echoed into it.
import { getBiltAdapter } from './_lib/bilt/adapter';
import { methodNotAllowed, redirectTo } from './_lib/bilt/fn';
import { constantTimeEqual, parseSignInState, safeReturnTo, withQuery } from './_lib/bilt/util';
import { memberWithLedgerBalance } from './_lib/core/index';
import { withState } from './_lib/store/index';

type Reason = 'bad_state' | 'state_mismatch' | 'signin_failed' | 'server_error';

function fail(returnTo: string, reason: Reason): Response {
  return redirectTo(withQuery(returnTo, { bilt: 'error', reason }));
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'GET') return methodNotAllowed(['GET']);
  let returnTo = '/';
  try {
    const url = new URL(req.url);
    const parsed = parseSignInState(url.searchParams.get('state'));
    if (!parsed) return fail('/', 'bad_state');
    const adapter = getBiltAdapter();

    // 1. Check the nonce and use it up in the same step (single use). A
    //    mismatch changes nothing and learns nothing about the session.
    const claim = await withState<{ ok: false } | { ok: true; returnTo: string }>(parsed.sessionId, (state) => {
      const pending = state.auth.pendingState;
      if (typeof pending !== 'string' || pending.length === 0 || !constantTimeEqual(pending, parsed.nonce)) {
        return { state, result: { ok: false } };
      }
      const auth = { ...state.auth };
      delete auth.pendingState;
      delete auth.returnTo;
      return { state: { ...state, auth }, result: { ok: true, returnTo: safeReturnTo(state.auth.returnTo) } };
    });
    if (!claim.ok) return fail('/', 'state_mismatch');
    returnTo = claim.returnTo;

    // 2. Finish the sign-in with the adapter. The nonce stays used either way.
    let signedIn: Awaited<ReturnType<typeof adapter.completeSignIn>>;
    try {
      signedIn = await adapter.completeSignIn({ origin: url.origin, query: url.searchParams });
    } catch {
      return fail(returnTo, 'signin_failed');
    }

    // 3. Save the member; server-only values stay under `auth` (never sent to the browser).
    //    The shown balance comes from this session's ledger, not from the sign-in alone, so
    //    connecting again does not give back points that were already given.
    await withState(parsed.sessionId, (state) => ({
      state: {
        ...state,
        member: memberWithLedgerBalance(state, signedIn.member),
        auth: signedIn.serverOnly ? { ...state.auth, serverOnly: { ...signedIn.serverOnly } } : state.auth,
      },
      result: null,
    }));
    return redirectTo(withQuery(returnTo, { bilt: 'connected' }));
  } catch {
    return fail(returnTo, 'server_error');
  }
}
