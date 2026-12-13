// POST bilt-stub { action, state? , checkoutId? }
// Stands in for Bilt's hosted pages in the demo. 404 unless the adapter is the
// stub. It never credits anything: `complete-checkout` only records the outcome
// the stub adapter will report, and `bilt-checkout-verify` does the crediting.
import type { BiltStubResponse } from '../../shared/types';
import { getBiltAdapter } from './_lib/bilt/adapter';
import { failure, methodNotAllowed, notFound, readObject, requireString } from './_lib/bilt/fn';
import { stubEndpointEnabled } from './_lib/bilt/stub';
import { constantTimeEqual, parseSignInState } from './_lib/bilt/util';
import { DomainError } from './_lib/core/index';
import { json, sessionIdFrom } from './_lib/http';
import { withState } from './_lib/store/index';

const badState = () => new DomainError('BAD_STATE', 'This sign-in link is not valid any more. Start again from the app.', 400);

export default async function handler(req: Request): Promise<Response> {
  try {
    if (!stubEndpointEnabled(getBiltAdapter().mode)) return notFound();
    const sessionId = sessionIdFrom(req);
    if (req.method !== 'POST') return methodNotAllowed(['POST']);
    const input = await readObject(req);
    const action = input.action;

    if (action === 'signin') {
      const state = requireString(input, 'state');
      const parsed = parseSignInState(state);
      // The state must be this session's own: <this session id>.<its pending nonce>.
      if (!parsed || !constantTimeEqual(parsed.sessionId, sessionId)) throw badState();
      const pending = await withState(sessionId, (s) => ({ state: s, result: s.auth.pendingState }));
      if (typeof pending !== 'string' || pending.length === 0 || !constantTimeEqual(pending, parsed.nonce)) throw badState();
      const origin = new URL(req.url).origin;
      const body: BiltStubResponse = {
        url: `${origin}/.netlify/functions/bilt-oauth-callback?code=stub&state=${encodeURIComponent(state)}`,
      };
      return json(body);
    }

    if (action === 'complete-checkout' || action === 'cancel-checkout') {
      const checkoutId = requireString(input, 'checkoutId');
      const outcome = action === 'complete-checkout' ? ('paid' as const) : ('cancelled' as const);
      const body = await withState<BiltStubResponse>(sessionId, (state) => {
        const index = state.checkouts.findIndex((c) => c.id === checkoutId);
        if (index < 0) throw new DomainError('NOT_FOUND', 'Checkout not found.', 404);
        const checkout = state.checkouts[index];
        if (checkout.mode !== 'stub') throw new DomainError('CHECKOUT_NOT_STUB', 'This checkout is not a demo stub checkout.', 409);
        if (checkout.status !== 'pending' || (checkout.stubOutcome !== undefined && checkout.stubOutcome !== outcome)) {
          throw new DomainError('CHECKOUT_NOT_PENDING', 'This checkout is already finished.', 409);
        }
        const checkouts = state.checkouts.map((c, i) => (i === index ? { ...c, stubOutcome: outcome } : c));
        return { state: { ...state, checkouts }, result: { status: outcome } };
      });
      return json(body);
    }

    throw new DomainError('BAD_REQUEST', 'Unknown action.', 400, { action: 'Use signin, complete-checkout or cancel-checkout.' });
  } catch (err) {
    return failure(err);
  }
}
