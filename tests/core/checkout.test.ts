import { describe, expect, it } from 'vitest';
import {
  creditBagPurchase, donate, findCampaign, findCheckout, registerCheckout, updateCheckout,
} from '../../netlify/functions/_lib/core/index';
import type { Checkout, DemoState } from '../../shared/types';
import { campaignOf, catchErr, connectedState, deepFreeze, FRIDGE, key, LATER, NOW, PANTRY, SHELTER } from './helpers';

function checkout(overrides: Partial<Checkout> & Record<string, unknown> = {}): Checkout {
  return {
    id: 'chk-1', campaignId: PANTRY, memberId: 'demo-member', amountCents: 1200, status: 'pending',
    credited: false, mode: 'stub', createdAt: NOW.toISOString(), ...overrides,
  } as Checkout;
}

function registered(extra: Record<string, unknown> = {}): DemoState {
  return deepFreeze(registerCheckout(connectedState(), checkout(extra)));
}

describe('registerCheckout', () => {
  it('appends the checkout, keeps extra fields, and leaves the input alone', () => {
    const s0 = connectedState();
    const s1 = registerCheckout(s0, checkout({ providerRef: 'ref-123', stubOutcome: 'paid' }));
    expect(s0.checkouts).toHaveLength(0);
    expect(s1.checkouts).toHaveLength(1);
    expect(s1.checkouts[0]).toEqual(checkout({ providerRef: 'ref-123', stubOutcome: 'paid' }));
  });

  it('rejects a duplicate id', () => {
    const err = catchErr(() => registerCheckout(registered(), checkout()));
    expect(err.code).toBe('DUPLICATE_CHECKOUT');
    expect(err.status).toBe(409);
  });

  it('the campaign must exist, be approved and have a purchase offer', () => {
    const s = connectedState();
    expect(catchErr(() => registerCheckout(s, checkout({ campaignId: 'nope' }))).code).toBe('NOT_FOUND');
    expect(catchErr(() => registerCheckout(s, checkout({ campaignId: SHELTER }))).code).toBe('CAMPAIGN_NOT_APPROVED'); // funded
    expect(catchErr(() => registerCheckout(s, checkout({ campaignId: FRIDGE }))).code).toBe('NO_PURCHASE_OFFER'); // sponsor, no offer
  });
});

describe('creditBagPurchase', () => {
  it('does not credit while the checkout is not paid', () => {
    for (const status of ['pending', 'failed', 'cancelled'] as const) {
      const s = deepFreeze(updateCheckout(registered(), 'chk-1', { status }));
      const out = creditBagPurchase(s, { checkoutId: 'chk-1' }, LATER);
      expect(out.credited).toBe(false);
      expect(out.alreadyCredited).toBe(false);
      expect(out.state).toBe(s);
      expect(out.campaign.sponsor?.purchaseOffer?.contributedCents).toBe(0);
      expect(s.sponsorContributions).toEqual([]);
    }
  });

  it('credits a paid checkout exactly once', () => {
    const paid = deepFreeze(updateCheckout(registered({ providerRef: 'ref-123' }), 'chk-1', { status: 'paid' }));
    const first = creditBagPurchase(paid, { checkoutId: 'chk-1' }, LATER);
    expect(first.credited).toBe(true);
    expect(first.alreadyCredited).toBe(false);
    expect(first.campaign.id).toBe(PANTRY);
    expect(first.campaign.sponsor?.purchaseOffer?.contributedCents).toBe(200);
    expect(first.campaign.sponsor?.matchUsedCents).toBe(14700); // the match budget is separate and untouched
    expect(first.state.sponsorContributions).toHaveLength(1);
    expect(first.state.sponsorContributions[0]).toMatchObject({
      campaignId: PANTRY, kind: 'purchase', amountCents: 200, checkoutId: 'chk-1', createdAt: LATER.toISOString(),
    });
    expect(findCheckout(first.state, 'chk-1')).toMatchObject({ credited: true, status: 'paid', providerRef: 'ref-123' });
    expect(findCheckout(paid, 'chk-1')?.credited).toBe(false); // input untouched

    const s2 = deepFreeze(first.state);
    for (let i = 0; i < 3; i += 1) {
      const again = creditBagPurchase(s2, { checkoutId: 'chk-1' }, LATER);
      expect(again.credited).toBe(false);
      expect(again.alreadyCredited).toBe(true);
      expect(again.state).toBe(s2);
      expect(again.campaign.sponsor?.purchaseOffer?.contributedCents).toBe(200);
    }
    expect(s2.sponsorContributions).toHaveLength(1);
  });

  it('two paid checkouts each credit once', () => {
    let s = registerCheckout(registered(), checkout({ id: 'chk-2' }));
    s = updateCheckout(updateCheckout(s, 'chk-1', { status: 'paid' }), 'chk-2', { status: 'paid' });
    s = creditBagPurchase(s, { checkoutId: 'chk-1' }, LATER).state;
    s = creditBagPurchase(s, { checkoutId: 'chk-2' }, LATER).state;
    s = creditBagPurchase(s, { checkoutId: 'chk-1' }, LATER).state;
    expect(campaignOf(s, PANTRY).sponsor?.purchaseOffer?.contributedCents).toBe(400);
    expect(s.sponsorContributions.filter((c) => c.kind === 'purchase')).toHaveLength(2);
  });

  it('an unknown checkout is NOT_FOUND 404', () => {
    for (const checkoutId of ['nope', '', undefined as unknown as string]) {
      const err = catchErr(() => creditBagPurchase(registered(), { checkoutId }, LATER));
      expect(err.code).toBe('NOT_FOUND');
      expect(err.status).toBe(404);
    }
  });

  it('a paid purchase still counts if the campaign reached its goal in the meantime', () => {
    let s: DemoState = registered();
    s = donate(s, { campaignId: PANTRY, memberId: 'member-2', points: 50000, idempotencyKey: key(1) }, LATER).state;
    expect(campaignOf(s, PANTRY).status).toBe('funded');
    s = updateCheckout(s, 'chk-1', { status: 'paid' });
    const out = creditBagPurchase(s, { checkoutId: 'chk-1' }, LATER);
    expect(out.credited).toBe(true);
    expect(out.campaign.sponsor?.purchaseOffer?.contributedCents).toBe(200);
  });
});

describe('updateCheckout and read helpers', () => {
  it('merges a patch into a new state and keeps other fields', () => {
    const s0 = registered({ providerRef: 'ref-123' });
    const s1 = updateCheckout(s0, 'chk-1', { status: 'paid', stubOutcome: 'paid' });
    expect(findCheckout(s0, 'chk-1')?.status).toBe('pending');
    expect(findCheckout(s1, 'chk-1')).toMatchObject({ id: 'chk-1', status: 'paid', providerRef: 'ref-123', stubOutcome: 'paid', credited: false });
  });

  it('cannot set credited or change the id through a patch', () => {
    const s1 = updateCheckout(registered(), 'chk-1', { credited: true, id: 'other', status: 'paid' });
    expect(findCheckout(s1, 'chk-1')).toMatchObject({ id: 'chk-1', credited: false, status: 'paid' });
    expect(findCheckout(s1, 'other')).toBeUndefined();
    // so the purchase can still be credited, once
    expect(creditBagPurchase(s1, { checkoutId: 'chk-1' }, LATER).credited).toBe(true);
  });

  it('unknown ids', () => {
    expect(catchErr(() => updateCheckout(registered(), 'nope', { status: 'paid' })).code).toBe('NOT_FOUND');
    expect(findCheckout(registered(), 'nope')).toBeUndefined();
    expect(findCampaign(registered(), 'nope')).toBeUndefined();
    expect(findCampaign(registered(), PANTRY)?.title).toBe('Stock the Christopher Street Pantry for the Holidays');
  });
});
