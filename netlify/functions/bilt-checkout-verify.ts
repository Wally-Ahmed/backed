// POST bilt-checkout-verify { checkoutId } -> { status, credited, alreadyCredited, campaign }
// The ONLY place a bag purchase is credited. The status comes from the Bilt
// adapter (stub: the outcome recorded by the demo checkout page; staging: a
// verified webhook or a session read). The request body carries no payment
// claim: only `checkoutId` is read, anything else is ignored.
import type { Checkout, CheckoutVerifyResponse } from '../../shared/types';
import { getBiltAdapter } from './_lib/bilt/adapter';
import { failure, methodNotAllowed, readObject, requireString } from './_lib/bilt/fn';
import { readRecordedOutcome, sessionOutcomeKey, type BiltRecordedOutcome } from './_lib/bilt/webhook';
import { creditBagPurchase, DomainError } from './_lib/core/index';
import { json, sessionIdFrom } from './_lib/http';
import { getStore, withState } from './_lib/store/index';

const checkoutNotFound = () => new DomainError('NOT_FOUND', 'Checkout not found.', 404);

export default async function handler(req: Request): Promise<Response> {
  try {
    const sessionId = sessionIdFrom(req);
    if (req.method !== 'POST') return methodNotAllowed(['POST']);
    const input = await readObject(req);
    const checkoutId = requireString(input, 'checkoutId');
    const adapter = getBiltAdapter();

    // The checkout must belong to this session's state.
    const snapshot = await withState(sessionId, (state) => {
      const found = state.checkouts.find((c) => c.id === checkoutId);
      if (!found) throw checkoutNotFound();
      return { state, result: { ...found } as Checkout };
    });

    // Ask the adapter only while the checkout is still open. A final status is
    // never asked about again, so `paid` cannot be downgraded later.
    let reported: Checkout['status'] = snapshot.status;
    if (snapshot.status === 'pending') {
      let recordedOutcome: BiltRecordedOutcome | null = null;
      if (adapter.mode === 'staging') {
        const key = sessionOutcomeKey(snapshot.providerRef);
        if (key) recordedOutcome = readRecordedOutcome(await getStore().get(key));
      }
      // If this throws (Bilt unreachable, error answer) nothing is written.
      reported = await adapter.getCheckoutStatus({ checkout: snapshot, providerRef: snapshot.providerRef, recordedOutcome });
    }

    const body = await withState<CheckoutVerifyResponse>(sessionId, (state) => {
      const index = state.checkouts.findIndex((c) => c.id === checkoutId);
      if (index < 0) throw checkoutNotFound();
      let next = state;
      if (state.checkouts[index].status === 'pending' && reported !== 'pending') {
        next = { ...state, checkouts: state.checkouts.map((c, i) => (i === index ? { ...c, status: reported } : c)) };
      }
      // Credits at most once, and only when the stored status is `paid`.
      const credit = creditBagPurchase(next, { checkoutId }, new Date());
      const stored = credit.state.checkouts.find((c) => c.id === checkoutId) as Checkout;
      return {
        state: credit.state,
        result: { status: stored.status, credited: credit.credited, alreadyCredited: credit.alreadyCredited, campaign: credit.campaign },
      };
    });
    return json(body);
  } catch (err) {
    return failure(err);
  }
}
