// GET bilt-oauth-callback?state=<nonce>&... -> 302
// Also reached as GET /callback (dev shim route and netlify.toml redirect):
// the redirect URI the hackathon guide allows for the Member MCP sign-in.
//
// A browser navigation (no session header). `state` is the nonce alone; the
// session is found on the server from it (signin-state.ts), once, and the
// nonce must then match the one `bilt-oauth-start` stored in that session.
// The redirect target is always a stored, validated same-origin path plus
// fixed words: nothing from the query string is echoed into it, not even the
// authorization server's `error` or `error_description`.
import type { DemoState, Member } from '../../shared/types';
import { getSignInProvider } from './_lib/bilt/adapter';
import { methodNotAllowed, redirectTo } from './_lib/bilt/fn';
import { signInReasonOf, type SignInReason } from './_lib/bilt/mcp/oauth';
import { SERVER_ONLY_KEY } from './_lib/bilt/mcp/provider';
import { takeSignInSession } from './_lib/bilt/signin-state';
import { constantTimeEqual, parseSignInState, safeReturnTo, withQuery } from './_lib/bilt/util';
import { memberWithLedgerBalance } from './_lib/core/index';
import { withState } from './_lib/store/index';

type Reason = 'bad_state' | 'state_mismatch' | 'signin_failed' | 'server_error' | SignInReason;

function fail(returnTo: string, reason: Reason): Response {
  return redirectTo(withQuery(returnTo, { bilt: 'error', reason }));
}

/** The member to store. A live member never carries a simulated balance. */
function memberToStore(state: DemoState, member: Member): Member {
  if (member.mode !== 'live') return memberWithLedgerBalance(state, member);
  return { id: member.id, mode: 'live', fieldLabel: member.fieldLabel, fieldValue: member.fieldValue };
}

/**
 * `auth` after a sign-in. Our own key is replaced (or removed when this
 * sign-in set none); every other key under `serverOnly` is kept as it is.
 */
function authAfterSignIn(auth: DemoState['auth'], serverOnly: Record<string, unknown> | undefined): DemoState['auth'] {
  const had = auth.serverOnly !== undefined && SERVER_ONLY_KEY in auth.serverOnly;
  if (!serverOnly && !had) return auth;
  const merged: Record<string, unknown> = { ...(auth.serverOnly ?? {}) };
  delete merged[SERVER_ONLY_KEY];
  Object.assign(merged, serverOnly ?? {});
  const next = { ...auth };
  if (Object.keys(merged).length > 0) next.serverOnly = merged;
  else delete next.serverOnly;
  return next;
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'GET') return methodNotAllowed(['GET']);
  let returnTo = '/';
  try {
    const url = new URL(req.url);
    const parsed = parseSignInState(url.searchParams.get('state'));
    if (!parsed) return fail('/', 'bad_state');
    const provider = getSignInProvider(process.env, url.origin);

    // 1. Find the session this nonce was issued to (the entry is taken, so it
    //    works once), then check the nonce against that session and use it up
    //    in the same step. A mismatch changes nothing and learns nothing about
    //    any session.
    const sessionId = await takeSignInSession(parsed.nonce);
    if (!sessionId) return fail('/', 'state_mismatch');
    const claim = await withState<{ ok: false } | { ok: true; returnTo: string }>(sessionId, (state) => {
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

    // 2. Finish the sign-in with the provider. The nonce stays used either way.
    //    A live sign-in that fails says why with one of its own fixed words.
    let signedIn: Awaited<ReturnType<typeof provider.completeSignIn>>;
    try {
      signedIn = await provider.completeSignIn({ origin: url.origin, query: url.searchParams });
    } catch (err) {
      return fail(returnTo, signInReasonOf(err) ?? 'signin_failed');
    }

    // 3. Save the member; server-only values stay under `auth` (never sent to the browser).
    //    A stub member's shown balance comes from this session's ledger, not from the sign-in
    //    alone, so connecting again does not give back points that were already given. A live
    //    member has no balance here at all: the ledger is simulated and must not look real.
    await withState(sessionId, (state) => ({
      state: {
        ...state,
        member: memberToStore(state, signedIn.member),
        auth: authAfterSignIn(state.auth, signedIn.serverOnly),
      },
      result: null,
    }));
    return redirectTo(withQuery(returnTo, { bilt: 'connected' }));
  } catch {
    return fail(returnTo, 'server_error');
  }
}
