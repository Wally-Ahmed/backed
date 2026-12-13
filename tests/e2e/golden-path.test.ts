// L5 end-to-end golden path: the whole demo in one session, calling the real
// function handlers with real Request objects against the memory store. The
// numbers asserted are the intended demo numbers from BUILD-PLAN.md, not
// whatever the code happens to return.
import { describe, expect, it } from 'vitest';
import campaignsHandler from '../../netlify/functions/campaigns';
import donateHandler from '../../netlify/functions/donate';
import resetHandler from '../../netlify/functions/reset-demo';
import reviewHandler from '../../netlify/functions/review';
import startHandler from '../../netlify/functions/bilt-oauth-start';
import stubHandler from '../../netlify/functions/bilt-stub';
import callbackHandler from '../../netlify/functions/bilt-oauth-callback';
import memberHandler from '../../netlify/functions/bilt-member';
import createCheckoutHandler from '../../netlify/functions/bilt-checkout-create';
import verifyHandler from '../../netlify/functions/bilt-checkout-verify';
import { REVIEW_CHECKLIST } from '../../shared/types';
import type { Campaign } from '../../shared/types';
import { call, installIsolation, ORIGIN, PANTRY } from '../bilt/harness';

installIsolation();

const ALL_TICKED = Object.fromEntries(REVIEW_CHECKLIST.map((k) => [k, true]));
const NEW_CAMPAIGN = {
  title: 'Books for the Grove Street Reading Room',
  category: 'school',
  neighborhood: 'Greenwich Village',
  goalPoints: 8000,
  paysFor: 'Forty picture books from a local bookshop',
  payee: 'Hudson Street Books',
  story: 'A fictional reading room for the demo.',
};

const pantryIn = (list: Campaign[]) => list.find((c) => c.id === PANTRY) as Campaign;

describe('golden path, one demo session', () => {
  it('runs the whole demo from seed to reset with the intended numbers', async () => {
    // 1. Discover: the seeded pantry numbers.
    const first = await call(campaignsHandler);
    expect(first.status).toBe(200);
    expect(first.body.member).toBeNull();
    expect(first.body.bilt.mode).toBe('stub');
    expect(first.body.campaigns).toHaveLength(6);
    const seedPantry = pantryIn(first.body.campaigns);
    expect(seedPantry.pointsRaised).toBe(34_300);
    expect(seedPantry.goalPoints).toBe(50_000);
    expect(seedPantry.supporterCount).toBe(49);
    expect(seedPantry.sponsor?.matchUsedCents).toBe(14_700);
    expect(seedPantry.sponsor?.matchBudgetCents).toBe(15_000);
    expect(seedPantry.sponsor?.purchaseOffer?.contributedCents).toBe(0);

    // 2. Giving without a member is refused.
    const anon = await call(donateHandler, { method: 'POST', body: { campaignId: PANTRY, points: 100, idempotencyKey: 'golden-anon-0001' } });
    expect(anon.status).toBe(401);

    // 3. Stub sign-in: start, the demo page, then the callback (a browser navigation without the header).
    const start = await call(startHandler, { query: `?returnTo=${encodeURIComponent('/start')}` });
    expect(start.status).toBe(200);
    const signinPage = new URL(start.body.url);
    expect(signinPage.pathname).toBe('/demo/bilt-signin');
    const state = signinPage.searchParams.get('state') as string;
    const stub = await call(stubHandler, { method: 'POST', body: { action: 'signin', state } });
    expect(stub.status).toBe(200);
    const callbackUrl = new URL(stub.body.url);
    expect(callbackUrl.origin).toBe(ORIGIN);
    const cb = await call(callbackHandler, { session: null, query: callbackUrl.search });
    expect(cb.status).toBe(302);
    expect(cb.headers.get('location')).toBe('/start?bilt=connected');
    const member = await call(memberHandler);
    expect(member.body.member).toMatchObject({ id: 'demo-member', mode: 'stub', fieldLabel: 'Points balance (demo)', pointsBalance: 12_400 });

    // 4. Give 100 points: the 50th supporter unlocks the last $3.
    const give = await call(donateHandler, { method: 'POST', body: { campaignId: PANTRY, points: 100, idempotencyKey: 'golden-give-0001' } });
    expect(give.status).toBe(200);
    expect(give.body.match.unlockedCents).toBe(300);
    expect(give.body.match.newSupporter).toBe(true);
    expect(give.body.match.supporterNumber).toBe(50);
    expect(give.body.match.budgetExhausted).toBe(true);
    expect(give.body.campaign.supporterCount).toBe(50);
    expect(give.body.campaign.pointsRaised).toBe(34_400);
    expect(give.body.campaign.sponsor.matchUsedCents).toBe(15_000);
    expect(give.body.member.pointsBalance).toBe(12_300);

    // 5. Giving again (new key) adds points but no second match and no new supporter.
    const again = await call(donateHandler, { method: 'POST', body: { campaignId: PANTRY, points: 100, idempotencyKey: 'golden-give-0002' } });
    expect(again.status).toBe(200);
    expect(again.body.match.unlockedCents).toBe(0);
    expect(again.body.match.newSupporter).toBe(false);
    expect(again.body.campaign.supporterCount).toBe(50);
    expect(again.body.campaign.pointsRaised).toBe(34_500);
    expect(again.body.campaign.sponsor.matchUsedCents).toBe(15_000);
    expect(again.body.member.pointsBalance).toBe(12_200);

    // 6. "Groceries that give": the bag purchase credits +$2 once, only after the stub page completes it.
    const checkout = await call(createCheckoutHandler, { method: 'POST', body: { campaignId: PANTRY } });
    expect(checkout.status).toBe(200);
    expect(checkout.body.mode).toBe('stub');
    expect(checkout.body.presentation.kind).toBe('redirect');
    const checkoutId = checkout.body.checkoutId as string;
    const page = new URL(checkout.body.presentation.url);
    expect(page.pathname).toBe('/demo/bilt-checkout');
    expect(page.searchParams.get('return')).toBe(`/campaign/${PANTRY}?checkout=${checkoutId}`);

    const early = await call(verifyHandler, { method: 'POST', body: { checkoutId } });
    expect(early.status).toBe(200);
    expect(early.body.status).toBe('pending');
    expect(early.body.credited).toBe(false);
    expect(early.body.campaign.sponsor.purchaseOffer.contributedCents).toBe(0);

    const complete = await call(stubHandler, { method: 'POST', body: { action: 'complete-checkout', checkoutId } });
    expect(complete.status).toBe(200);

    const paid = await call(verifyHandler, { method: 'POST', body: { checkoutId } });
    expect(paid.body.status).toBe('paid');
    expect(paid.body.credited).toBe(true);
    expect(paid.body.alreadyCredited).toBe(false);
    expect(paid.body.campaign.sponsor.purchaseOffer.contributedCents).toBe(200);

    const repeat = await call(verifyHandler, { method: 'POST', body: { checkoutId } });
    expect(repeat.body.credited).toBe(false);
    expect(repeat.body.alreadyCredited).toBe(true);
    expect(repeat.body.campaign.sponsor.purchaseOffer.contributedCents).toBe(200);

    // 7. Start a campaign: over the cap is refused with a field error; a valid one is pending.
    const overCap = await call(campaignsHandler, { method: 'POST', body: { ...NEW_CAMPAIGN, goalPoints: 50_001 } });
    expect(overCap.status).toBe(400);
    expect(overCap.body.error.fields.goalPoints).toBeTruthy();

    const created = await call(campaignsHandler, { method: 'POST', body: NEW_CAMPAIGN });
    expect(created.status).toBe(201);
    const newId = created.body.campaign.id as string;
    expect(created.body.campaign.status).toBe('pending');
    const listed = await call(campaignsHandler);
    expect(listed.body.campaigns.some((c: Campaign) => c.id === newId)).toBe(false);
    expect(listed.body.mine.map((c: Campaign) => c.id)).toContain(newId);
    const queue = await call(reviewHandler);
    expect(queue.body.queue.map((c: Campaign) => c.id)).toContain(newId);

    // 8. Review: an incomplete checklist cannot approve; a full one publishes it.
    const partial = await call(reviewHandler, { method: 'POST', body: { campaignId: newId, decision: 'approve', checklist: { ...ALL_TICKED, no_personal_data: false } } });
    expect(partial.status).toBe(400);
    const approved = await call(reviewHandler, { method: 'POST', body: { campaignId: newId, decision: 'approve', checklist: ALL_TICKED } });
    expect(approved.status).toBe(200);
    expect(approved.body.campaign.status).toBe('approved');
    const publicList = await call(campaignsHandler);
    expect(publicList.body.campaigns).toHaveLength(7);
    expect(publicList.body.campaigns.find((c: Campaign) => c.id === newId)?.status).toBe('approved');

    // 9. Reset: seed numbers back, purchase credit gone, member disconnected.
    const reset = await call(resetHandler, { method: 'POST' });
    expect(reset.status).toBe(200);
    expect(reset.body.member).toBeNull();
    const after = await call(campaignsHandler);
    expect(after.body.member).toBeNull();
    expect(after.body.campaigns).toHaveLength(6);
    const resetPantry = pantryIn(after.body.campaigns);
    expect(resetPantry.pointsRaised).toBe(34_300);
    expect(resetPantry.supporterCount).toBe(49);
    expect(resetPantry.sponsor?.matchUsedCents).toBe(14_700);
    expect(resetPantry.sponsor?.purchaseOffer?.contributedCents).toBe(0);
    expect((await call(memberHandler)).body.member).toBeNull();
    expect((await call(donateHandler, { method: 'POST', body: { campaignId: PANTRY, points: 100, idempotencyKey: 'golden-after-0001' } })).status).toBe(401);
  });
});
