// POST bilt-checkout-create { campaignId } -> { checkoutId, mode, presentation }
// Starts the sponsor "bag" purchase through the Bilt adapter. The price comes
// from the campaign's offer on the server, never from the browser. The
// checkout is registered only after the adapter call succeeded: a refused
// call leaves nothing behind, and the next attempt gets a fresh checkout id
// (so a fresh Bilt order id and Idempotency-Key).
import { randomUUID } from 'node:crypto';
import type { Checkout, CheckoutCreateResponse } from '../../shared/types';
import { getBiltAdapter } from './_lib/bilt/adapter';
import { failure, methodNotAllowed, readObject, requireString } from './_lib/bilt/fn';
import { ensureCheckoutCustomerId } from './_lib/bilt/staging';
import { DomainError, registerCheckout } from './_lib/core/index';
import { json, sessionIdFrom } from './_lib/http';
import { withState } from './_lib/store/index';

const notConnected = () => new DomainError('NOT_CONNECTED', 'Connect a member before buying.', 401);

export default async function handler(req: Request): Promise<Response> {
  try {
    const sessionId = sessionIdFrom(req);
    if (req.method !== 'POST') return methodNotAllowed(['POST']);
    const input = await readObject(req);
    const campaignId = requireString(input, 'campaignId');
    const adapter = getBiltAdapter();
    const origin = new URL(req.url).origin;

    const snapshot = await withState(sessionId, (state) => {
      if (!state.member) throw notConnected();
      const campaign = state.campaigns.find((c) => c.id === campaignId);
      if (!campaign) throw new DomainError('NOT_FOUND', 'Campaign not found.', 404);
      if (campaign.status !== 'approved') {
        throw new DomainError('CAMPAIGN_NOT_APPROVED', 'Only approved campaigns take sponsor purchases.', 409);
      }
      const offer = campaign.sponsor?.purchaseOffer;
      if (!offer) throw new DomainError('NO_PURCHASE_OFFER', 'This campaign has no sponsor purchase offer.', 409);
      // Staging (Bilt guest checkout): the session's own opaque customer id is
      // made here, on the first checkout, inside the session lock, and reused
      // after. It does not come from sign-in. Other server-only keys are kept.
      let next = state;
      if (adapter.mode === 'staging') {
        const ensured = ensureCheckoutCustomerId(state.auth.serverOnly);
        if (ensured.minted) next = { ...state, auth: { ...state.auth, serverOnly: ensured.serverOnly } };
      }
      return {
        state: next,
        result: { member: { ...state.member }, serverOnly: next.auth.serverOnly, itemName: offer.itemName, priceCents: offer.priceCents },
      };
    });

    const checkoutId = randomUUID();
    const returnUrl = `${origin}/campaign/${encodeURIComponent(campaignId)}?checkout=${checkoutId}`;
    // Outside the session lock: this can be a network call. If it throws, nothing is registered.
    const created = await adapter.createCheckout({
      origin,
      checkoutId,
      campaignId,
      itemName: snapshot.itemName,
      amountCents: snapshot.priceCents,
      returnUrl,
      member: snapshot.member,
      serverOnly: snapshot.serverOnly,
    });

    // Only the provider's session id is kept. The presentation (which carries
    // Bilt's one-time launch code in staging) goes to the browser and nowhere else.
    const checkout: Checkout = {
      id: checkoutId,
      campaignId,
      memberId: snapshot.member.id,
      amountCents: snapshot.priceCents,
      status: 'pending',
      credited: false,
      mode: adapter.mode,
      createdAt: new Date().toISOString(),
    };
    if (typeof created.providerRef === 'string') checkout.providerRef = created.providerRef;

    await withState(sessionId, (state) => {
      if (!state.member || state.member.id !== snapshot.member.id) throw notConnected();
      return { state: registerCheckout(state, checkout), result: null };
    });

    const body: CheckoutCreateResponse = { checkoutId, mode: adapter.mode, presentation: created.presentation };
    return json(body);
  } catch (err) {
    return failure(err);
  }
}
