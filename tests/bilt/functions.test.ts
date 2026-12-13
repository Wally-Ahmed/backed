// Function-level tests against the real core, store (memory) and http helpers.
import { describe, expect, it, vi } from 'vitest';
import createHandler from '../../netlify/functions/bilt-checkout-create';
import verifyHandler from '../../netlify/functions/bilt-checkout-verify';
import memberHandler from '../../netlify/functions/bilt-member';
import callbackHandler from '../../netlify/functions/bilt-oauth-callback';
import startHandler from '../../netlify/functions/bilt-oauth-start';
import stubHandler from '../../netlify/functions/bilt-stub';
import webhookHandler from '../../netlify/functions/bilt-webhook';
import donateHandler from '../../netlify/functions/donate';
import resetHandler from '../../netlify/functions/reset-demo';
import { rememberSignInSession, signInStateKey, SIGNIN_STATE_TTL_MS, takeSignInSession } from '../../netlify/functions/_lib/bilt/signin-state';
import { withState } from '../../netlify/functions/_lib/store/index';
import type { Campaign, DemoState } from '../../shared/types';
import {
  call,
  CHECKOUT_HOST,
  currentStore,
  fakeLaunchCode,
  fakeToken,
  installIsolation,
  jsonRes,
  makeWebhookKeys,
  mockBilt,
  ORIGIN,
  OTHER_SESSION,
  PANTRY,
  readState,
  SESSION,
  sessionEvent,
  SESSIONS_URL,
  TEST_PAYMENT_ID,
  TEST_SESSION_ID,
  TOKEN_URL,
  useStagingEnv,
  webhookId,
} from './harness';

installIsolation();

const STUB_LABEL = 'Bilt: demo stub, not connected to Bilt';
const STAGING_LABEL = 'Bilt Checkout staging, no real charge. Sign-in is a demo stub';
const DEMO_MEMBER = { id: 'demo-member', mode: 'stub', fieldLabel: 'Points balance (demo)', fieldValue: '12,400 pts', pointsBalance: 12400 };
const NO_OFFER = 'perry-robotics-fee';
const FUNDED = 'carmine-shelter-meals';

const pantry = (state: DemoState) => state.campaigns.find((c) => c.id === PANTRY) as Campaign;
const contributed = (state: DemoState) => pantry(state).sponsor?.purchaseOffer?.contributedCents;

async function start(returnTo?: string, session = SESSION) {
  const query = returnTo === undefined ? '' : `?returnTo=${encodeURIComponent(returnTo)}`;
  const res = await call(startHandler, { query, session });
  const state = res.status === 200 ? (new URL(res.body.url).searchParams.get('state') as string) : '';
  return { res, state };
}

function callback(state: string, code = 'stub') {
  return call(callbackHandler, { session: null, query: `?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}` });
}

/** The whole sign-in as the browser does it in stub mode: start, demo page, callback. */
async function signIn(returnTo = `/campaign/${PANTRY}`, session = SESSION) {
  const { state } = await start(returnTo, session);
  const stub = await call(stubHandler, { method: 'POST', session, body: { action: 'signin', state } });
  expect(stub.status).toBe(200);
  const url = new URL(stub.body.url);
  expect(url.origin + url.pathname).toBe(`${ORIGIN}/.netlify/functions/bilt-oauth-callback`);
  return call(callbackHandler, { session: null, query: url.search });
}

async function createCheckout(session = SESSION, campaignId = PANTRY) {
  return call(createHandler, { method: 'POST', session, body: { campaignId } });
}
const verify = (checkoutId: string, session = SESSION, extra: Record<string, unknown> = {}) =>
  call(verifyHandler, { method: 'POST', session, body: { checkoutId, ...extra } });
const stubAction = (action: string, checkoutId: string, session = SESSION) =>
  call(stubHandler, { method: 'POST', session, body: { action, checkoutId } });

describe('sign-in (demo stub)', () => {
  it('start, the demo page, then the callback connect the member', async () => {
    const { res, state } = await start(`/campaign/${PANTRY}`);
    expect(res.status).toBe(200);
    expect(res.body.mode).toBe('stub');
    expect(res.body.url).toBe(`${ORIGIN}/demo/bilt-signin?state=${encodeURIComponent(state)}`);
    expect(state).toMatch(/^[0-9a-f]{32}$/);
    const before = await readState();
    expect(before.member).toBeNull();
    expect(before.auth.pendingState).toBe(state);
    expect(before.auth.returnTo).toBe(`/campaign/${PANTRY}`);

    const stub = await call(stubHandler, { method: 'POST', body: { action: 'signin', state } });
    expect(stub.status).toBe(200);
    expect(stub.body).toEqual({ url: `${ORIGIN}/.netlify/functions/bilt-oauth-callback?code=stub&state=${encodeURIComponent(state)}` });

    const done = await callback(state);
    expect(done.status).toBe(302);
    expect(done.headers.get('location')).toBe(`/campaign/${PANTRY}?bilt=connected`);

    const after = await readState();
    expect(after.member).toEqual(DEMO_MEMBER);
    expect(after.auth.pendingState).toBeUndefined();
    const member = await call(memberHandler);
    expect(member.status).toBe(200);
    expect(member.body).toEqual({ member: DEMO_MEMBER, bilt: { mode: 'stub', label: STUB_LABEL } });
  });

  it('gives each start a fresh nonce', async () => {
    const a = await start('/');
    const b = await start('/');
    expect(a.state).not.toBe(b.state);
    // Only the latest nonce is valid.
    expect((await callback(a.state)).headers.get('location')).toBe('/?bilt=error&reason=state_mismatch');
    expect((await readState()).member).toBeNull();
    expect((await callback(b.state)).headers.get('location')).toBe('/?bilt=connected');
  });

  it('a wrong nonce fails and connects nobody', async () => {
    const { state } = await start(`/campaign/${PANTRY}`);
    const wrong = '0'.repeat(32);
    expect(wrong).not.toBe(state);
    // Nothing is stored under a nonce that was never issued, so this one finds no session at all.
    expect(await currentStore.store.get(signInStateKey(wrong))).toBeNull();
    const res = await callback(wrong);
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/?bilt=error&reason=state_mismatch');
    const after = await readState();
    expect(after.member).toBeNull();
    // The real nonce was not burned by the bad attempt.
    expect((await callback(state)).headers.get('location')).toBe(`/campaign/${PANTRY}?bilt=connected`);
  });

  it('a reused state fails and connects nobody', async () => {
    const { state } = await start('/');
    expect((await callback(state)).headers.get('location')).toBe('/?bilt=connected');
    await call(memberHandler, { method: 'DELETE' });
    expect((await readState()).member).toBeNull();
    const again = await callback(state);
    expect(again.status).toBe(302);
    expect(again.headers.get('location')).toBe('/?bilt=error&reason=state_mismatch');
    expect((await readState()).member).toBeNull();
  });

  it('a callback for a session that never started fails and connects nobody', async () => {
    const res = await callback('a'.repeat(32));
    expect(res.headers.get('location')).toBe('/?bilt=error&reason=state_mismatch');
    expect((await readState(OTHER_SESSION)).member).toBeNull();
    // No header is needed to reach the callback, so a made-up session id must not cost a store write.
    expect(currentStore.writes).toEqual([]);
  });

  it('a callback without code=stub fails, uses up the nonce and connects nobody', async () => {
    const { state } = await start(`/campaign/${PANTRY}`);
    const res = await callback(state, 'something-else');
    expect(res.headers.get('location')).toBe(`/campaign/${PANTRY}?bilt=error&reason=signin_failed`);
    expect((await readState()).member).toBeNull();
    expect((await callback(state)).headers.get('location')).toBe('/?bilt=error&reason=state_mismatch');
    expect((await readState()).member).toBeNull();
  });

  it('never echoes raw query input into the redirect', async () => {
    for (const state of ['', 'x', '//evil.invalid', 'https://evil.invalid/', `${SESSION}.zz`, `../../etc.${'a'.repeat(32)}`, `${SESSION}.${'a'.repeat(32)}\r\nset-cookie: x=1`]) {
      const res = await call(callbackHandler, { session: null, query: `?code=stub&state=${encodeURIComponent(state)}&returnTo=https://evil.invalid&reason=<script>` });
      expect(res.status).toBe(302);
      expect(['/?bilt=error&reason=bad_state', '/?bilt=error&reason=state_mismatch']).toContain(res.headers.get('location'));
    }
    const missing = await call(callbackHandler, { session: null });
    expect(missing.headers.get('location')).toBe('/?bilt=error&reason=bad_state');
    expect((await call(callbackHandler, { session: null, method: 'POST' })).status).toBe(405);
  });

  it.each([
    ['//evil.invalid/path'],
    ['https://evil.invalid/'],
    ['http://evil.invalid'],
    ['/\\evil.invalid'],
    ['\\\\evil.invalid'],
    ['/\t/evil.invalid'],
    ['/\n/evil.invalid'],
    ['/ /evil.invalid'],
    ['javascript:alert(1)'],
    ['evil.invalid'],
    ['///evil.invalid'],
    [''],
  ])('open-redirect attempt %j falls back to /', async (attempt) => {
    const { res, state } = await start(attempt);
    expect(res.status).toBe(200);
    expect((await readState()).auth.returnTo).toBe('/');
    const done = await callback(state);
    expect(done.headers.get('location')).toBe('/?bilt=connected');
  });

  it('keeps a safe returnTo, including its own query', async () => {
    const { state } = await start('/campaign/x?tab=updates#top');
    expect((await callback(state)).headers.get('location')).toBe('/campaign/x?tab=updates&bilt=connected#top');
    const fallback = await start();
    expect((await callback(fallback.state)).headers.get('location')).toBe('/?bilt=connected');
  });

  it('the demo page action only accepts this session’s own pending state', async () => {
    const mine = await start('/');
    const theirs = await start('/', OTHER_SESSION);
    for (const state of [theirs.state, '0'.repeat(32), 'garbage', `${SESSION}.${mine.state}`, `${OTHER_SESSION}.${theirs.state}`]) {
      const res = await call(stubHandler, { method: 'POST', body: { action: 'signin', state } });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('BAD_STATE');
    }
    expect((await call(stubHandler, { method: 'POST', body: { action: 'signin' } })).status).toBe(400);
    expect((await call(stubHandler, { method: 'POST', body: { action: 'make-me-rich' } })).status).toBe(400);
    expect((await call(stubHandler, { method: 'GET' })).status).toBe(405);
    expect((await call(stubHandler, { method: 'POST', session: null, body: { action: 'signin', state: mine.state } })).status).toBe(400);
  });

  it('bilt-member needs a session, shows null before sign-in, and DELETE disconnects', async () => {
    expect((await call(memberHandler, { session: null })).status).toBe(400);
    expect((await call(memberHandler)).body).toEqual({ member: null, bilt: { mode: 'stub', label: STUB_LABEL } });
    await signIn();
    const gone = await call(memberHandler, { method: 'DELETE' });
    expect(gone.status).toBe(200);
    expect(gone.body).toEqual({ member: null, bilt: { mode: 'stub', label: STUB_LABEL } });
    expect((await readState()).member).toBeNull();
    expect((await call(memberHandler, { method: 'POST' })).status).toBe(405);
  });
});

describe('sign-in state is the nonce alone', () => {
  const NONCE_A = 'a1'.repeat(16);
  const NONCE_B = 'b2'.repeat(16);

  it('keeps the demo session id out of the stub sign-in page URL', async () => {
    const { res, state } = await start('/');
    expect(state).toMatch(/^[0-9a-f]{32}$/);
    expect([...new URL(res.body.url).searchParams.keys()]).toEqual(['state']);
    for (const needle of [SESSION, encodeURIComponent(SESSION)]) {
      expect(res.body.url).not.toContain(needle);
      expect(res.text).not.toContain(needle);
    }
  });

  it('stores the pending nonce in the session and a 10-minute pointer to the session under signin-state/<nonce>', async () => {
    const before = Date.now();
    const { state } = await start('/');
    expect((await readState()).auth.pendingState).toBe(state);
    expect(signInStateKey(state)).toBe(`signin-state/${state}`);
    const entry = JSON.parse((await currentStore.store.get(signInStateKey(state))) as string);
    expect(entry).toEqual({ sessionId: SESSION, expiresAt: expect.any(Number) });
    expect(entry.expiresAt).toBeGreaterThanOrEqual(before + SIGNIN_STATE_TTL_MS);
    expect(entry.expiresAt).toBeLessThanOrEqual(Date.now() + SIGNIN_STATE_TTL_MS);
    expect(SIGNIN_STATE_TTL_MS).toBe(10 * 60 * 1000);
  });

  it('starting twice for one session removes the first nonce\u2019s store entry', async () => {
    const first = await start('/');
    expect(await currentStore.store.get(signInStateKey(first.state))).not.toBeNull();
    const second = await start('/');
    expect(second.state).not.toBe(first.state);
    expect(await currentStore.store.get(signInStateKey(first.state))).toBeNull();
    expect(await currentStore.store.get(signInStateKey(second.state))).not.toBeNull();
    // Only the latest nonce is left, and it is the one the session expects.
    expect((await readState()).auth.pendingState).toBe(second.state);
  });

  it('takeSignInSession is single use, and the entry is gone after the first take', async () => {
    await rememberSignInSession(NONCE_A, SESSION);
    expect(await takeSignInSession(NONCE_A)).toBe(SESSION);
    expect(await currentStore.store.get(signInStateKey(NONCE_A))).toBeNull();
    expect(await takeSignInSession(NONCE_A)).toBeNull();
    // A nonce that was never remembered finds nothing.
    expect(await takeSignInSession(NONCE_B)).toBeNull();
  });

  it('takeSignInSession returns null for an expired entry and deletes it', async () => {
    const now = 1_800_000_000_000;
    await rememberSignInSession(NONCE_A, SESSION, now);
    await rememberSignInSession(NONCE_B, SESSION, now);
    expect(await takeSignInSession(NONCE_A, now + SIGNIN_STATE_TTL_MS)).toBeNull();
    expect(await currentStore.store.get(signInStateKey(NONCE_A))).toBeNull();
    // One millisecond earlier it was still good.
    expect(await takeSignInSession(NONCE_B, now + SIGNIN_STATE_TTL_MS - 1)).toBe(SESSION);
  });

  it('takeSignInSession returns null for a malformed entry and deletes it', async () => {
    const good = { sessionId: SESSION, expiresAt: Date.now() + 60_000 };
    const malformed = [
      'not json',
      '',
      'null',
      '[]',
      '"text"',
      JSON.stringify({ ...good, sessionId: 5 }),
      JSON.stringify({ ...good, sessionId: 'short' }),
      JSON.stringify({ ...good, sessionId: '../etc/passwd-0000' }),
      JSON.stringify({ sessionId: SESSION }),
      JSON.stringify({ ...good, expiresAt: 'soon' }),
      JSON.stringify({ ...good, expiresAt: null }),
    ];
    for (const raw of malformed) {
      await currentStore.store.set(signInStateKey(NONCE_A), raw);
      expect(await takeSignInSession(NONCE_A), raw).toBeNull();
      expect(await currentStore.store.get(signInStateKey(NONCE_A)), raw).toBeNull();
    }
    // The same shape, well formed, is accepted: the cases above fail for their own reason.
    await currentStore.store.set(signInStateKey(NONCE_A), JSON.stringify(good));
    expect(await takeSignInSession(NONCE_A)).toBe(SESSION);
  });

  it('takeSignInSession returns null for a non-nonce input without touching the store', async () => {
    const get = vi.spyOn(currentStore.store, 'get');
    const del = vi.spyOn(currentStore.store, 'delete');
    const set = vi.spyOn(currentStore.store, 'set');
    for (const input of ['', 'x', 'A'.repeat(32), 'a'.repeat(31), 'a'.repeat(33), `${SESSION}.${NONCE_A}`, `../${NONCE_A}`, `${NONCE_A}\n`, 5 as unknown as string, null as unknown as string]) {
      expect(await takeSignInSession(input), String(input)).toBeNull();
    }
    expect(get).not.toHaveBeenCalled();
    expect(del).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
  });

  it('a callback whose state is the old <session id>.<nonce> form is refused as bad_state and connects nobody', async () => {
    const { state } = await start('/');
    const res = await callback(`${SESSION}.${state}`);
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/?bilt=error&reason=bad_state');
    expect((await readState()).member).toBeNull();
    // The refusal did not use up the real nonce.
    expect((await readState()).auth.pendingState).toBe(state);
    expect((await callback(state)).headers.get('location')).toBe('/?bilt=connected');
  });

  it('the demo page action refuses the old <session id>.<nonce> form too', async () => {
    const { state } = await start('/');
    const res = await call(stubHandler, { method: 'POST', body: { action: 'signin', state: `${SESSION}.${state}` } });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_STATE');
  });

  it('a nonce issued to session A cannot connect session B', async () => {
    const a = await start('/', SESSION);
    const b = await start('/', OTHER_SESSION);
    expect(a.state).not.toBe(b.state);

    // B cannot even get a callback link from A's nonce.
    const refused = await call(stubHandler, { method: 'POST', session: OTHER_SESSION, body: { action: 'signin', state: a.state } });
    expect(refused.status).toBe(400);
    expect(refused.body.error.code).toBe('BAD_STATE');

    // A's callback connects A, and only A.
    const done = await callback(a.state);
    expect(done.headers.get('location')).toBe('/?bilt=connected');
    expect((await readState(SESSION)).member).toEqual(DEMO_MEMBER);
    expect((await readState(OTHER_SESSION)).member).toBeNull();
    // B's own pending nonce was not touched.
    expect((await readState(OTHER_SESSION)).auth.pendingState).toBe(b.state);
    expect((await callback(b.state)).headers.get('location')).toBe('/?bilt=connected');
    expect((await readState(OTHER_SESSION)).member).toEqual(DEMO_MEMBER);
  });

  it('the callback answers state_mismatch when no session was ever issued this nonce', async () => {
    const res = await callback(NONCE_A);
    expect(res.headers.get('location')).toBe('/?bilt=error&reason=state_mismatch');
    expect(currentStore.writes).toEqual([]);
  });

  it('a pointer to a session whose own pending nonce differs connects nobody and is used up', async () => {
    await start('/');
    // A pointer for a nonce the session does not hold (as if the session had started again elsewhere).
    await rememberSignInSession(NONCE_A, SESSION);
    const res = await callback(NONCE_A);
    expect(res.headers.get('location')).toBe('/?bilt=error&reason=state_mismatch');
    expect((await readState()).member).toBeNull();
    expect(await currentStore.store.get(signInStateKey(NONCE_A))).toBeNull();
  });
});

describe('the demo balance across disconnect and reconnect', () => {
  const give = (points: number, key: string, campaignId = PANTRY) =>
    call(donateHandler, { method: 'POST', body: { campaignId, points, idempotencyKey: key } });
  const disconnect = () => call(memberHandler, { method: 'DELETE' });
  const member = async () => (await call(memberHandler)).body.member;

  it('donate, disconnect, reconnect: the balance and the shown field are unchanged', async () => {
    await signIn();
    expect((await give(1000, 'reconnect-key-0001')).body.member).toMatchObject({ pointsBalance: 11400, fieldValue: '11,400 pts' });

    expect((await disconnect()).body.member).toBeNull();
    await signIn();
    expect(await member()).toEqual({ ...DEMO_MEMBER, pointsBalance: 11400, fieldValue: '11,400 pts' });

    // Again, with a second donation to another campaign: the balance follows the whole ledger.
    expect((await give(400, 'reconnect-key-0002', NO_OFFER)).body.member.pointsBalance).toBe(11000);
    await disconnect();
    await signIn();
    expect(await member()).toEqual({ ...DEMO_MEMBER, pointsBalance: 11000, fieldValue: '11,000 pts' });
    expect((await readState()).member).toEqual({ ...DEMO_MEMBER, pointsBalance: 11000, fieldValue: '11,000 pts' });

    // Reconnecting gives nothing back, so the points cannot be given twice.
    const tooMuch = await give(11001, 'reconnect-key-0003', NO_OFFER);
    expect(tooMuch.status).toBe(400);
    expect(tooMuch.body.error.code).toBe('INSUFFICIENT_POINTS');
  });

  it('connecting again without disconnecting does not restore the balance either', async () => {
    await signIn();
    await give(1000, 'reconnect-key-0001');
    await signIn();
    expect(await member()).toMatchObject({ pointsBalance: 11400, fieldValue: '11,400 pts' });
  });

  it('a number sent by the browser is ignored', async () => {
    await signIn();
    await give(1000, 'reconnect-key-0001');
    await disconnect();
    const { state } = await start('/');
    await call(callbackHandler, { session: null, query: `?code=stub&state=${encodeURIComponent(state)}&pointsBalance=99999&balance=99999` });
    expect(await member()).toMatchObject({ pointsBalance: 11400, fieldValue: '11,400 pts' });
  });

  it('only Reset demo restores 12,400', async () => {
    await signIn();
    await give(1000, 'reconnect-key-0001');
    expect((await call(resetHandler, { method: 'POST' })).body.member).toBeNull();
    await signIn();
    expect(await member()).toEqual(DEMO_MEMBER);
    expect((await readState()).donations).toEqual([]);
  });

  it('holds in staging mode too, where sign-in is the same demo stub', async () => {
    useStagingEnv();
    const connect = async () => {
      const { state } = await start('/');
      await callback(state);
    };
    await connect();
    await give(1400, 'reconnect-key-0001');
    await disconnect();
    await connect();
    expect(await member()).toMatchObject({ pointsBalance: 11000, fieldValue: '11,000 pts' });
  });
});

describe('checkout (stub mode)', () => {
  it('create without a member is 401 NOT_CONNECTED and registers nothing', async () => {
    const res = await createCheckout();
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('NOT_CONNECTED');
    expect((await readState()).checkouts).toHaveLength(0);
  });

  it('create registers a pending, uncredited checkout priced from the offer', async () => {
    await signIn();
    const res = await call(createHandler, { method: 'POST', body: { campaignId: PANTRY, amountCents: 1, priceCents: 1 } });
    expect(res.status).toBe(200);
    expect(res.body.mode).toBe('stub');
    expect(res.body.presentation.kind).toBe('redirect');
    const url = new URL(res.body.presentation.url);
    expect(url.origin + url.pathname).toBe(`${ORIGIN}/demo/bilt-checkout`);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      checkout: res.body.checkoutId,
      item: '$12 holiday grocery bag',
      amountCents: '1200',
      return: `/campaign/${PANTRY}?checkout=${res.body.checkoutId}`,
    });
    const state = await readState();
    expect(state.checkouts).toHaveLength(1);
    expect(state.checkouts[0]).toMatchObject({
      id: res.body.checkoutId,
      campaignId: PANTRY,
      memberId: 'demo-member',
      amountCents: 1200,
      status: 'pending',
      credited: false,
      mode: 'stub',
    });
    expect(state.checkouts[0].stubOutcome).toBeUndefined();
    expect(contributed(state)).toBe(0);
  });

  it('create refuses unknown campaigns, campaigns without an offer and campaigns that are not approved', async () => {
    await signIn();
    expect((await createCheckout(SESSION, 'no-such-campaign')).status).toBe(404);
    const noOffer = await createCheckout(SESSION, NO_OFFER);
    expect(noOffer.status).toBe(409);
    expect(noOffer.body.error.code).toBe('NO_PURCHASE_OFFER');
    const funded = await createCheckout(SESSION, FUNDED);
    expect(funded.status).toBe(409);
    expect(funded.body.error.code).toBe('CAMPAIGN_NOT_APPROVED');
    expect((await call(createHandler, { method: 'POST', body: {} })).status).toBe(400);
    expect((await call(createHandler, { method: 'GET' })).status).toBe(405);
    expect((await readState()).checkouts).toHaveLength(0);
  });

  it('verify before completion is pending and credits nothing', async () => {
    await signIn();
    const { body } = await createCheckout();
    const res = await verify(body.checkoutId);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'pending', credited: false, alreadyCredited: false });
    expect(res.body.campaign.id).toBe(PANTRY);
    const state = await readState();
    expect(state.checkouts[0]).toMatchObject({ status: 'pending', credited: false });
    expect(contributed(state)).toBe(0);
    expect(state.sponsorContributions.filter((c) => c.kind === 'purchase')).toHaveLength(0);
  });

  it('a request body claiming the payment is paid changes nothing', async () => {
    await signIn();
    const { body } = await createCheckout();
    const res = await verify(body.checkoutId, SESSION, { status: 'paid', credited: true, stubOutcome: 'paid', stubStatus: 'paid', paid: true, mode: 'stub' });
    expect(res.body).toMatchObject({ status: 'pending', credited: false, alreadyCredited: false });
    const state = await readState();
    expect(state.checkouts[0]).toMatchObject({ status: 'pending', credited: false });
    expect(state.checkouts[0].stubOutcome).toBeUndefined();
    expect(contributed(state)).toBe(0);
  });

  it('after the stub page completes, verify credits once; a second verify reports alreadyCredited', async () => {
    await signIn();
    const { body } = await createCheckout();
    const completed = await stubAction('complete-checkout', body.checkoutId);
    expect(completed.status).toBe(200);
    expect(completed.body).toEqual({ status: 'paid' });
    // The stub page itself credits nothing.
    const between = await readState();
    expect(between.checkouts[0]).toMatchObject({ status: 'pending', credited: false, stubOutcome: 'paid' });
    expect(contributed(between)).toBe(0);

    const first = await verify(body.checkoutId);
    expect(first.body).toMatchObject({ status: 'paid', credited: true, alreadyCredited: false });
    expect(first.body.campaign.sponsor.purchaseOffer.contributedCents).toBe(200);

    const second = await verify(body.checkoutId);
    expect(second.body).toMatchObject({ status: 'paid', credited: false, alreadyCredited: true });
    expect(second.body.campaign.sponsor.purchaseOffer.contributedCents).toBe(200);

    const [a, b] = await Promise.all([verify(body.checkoutId), verify(body.checkoutId)]);
    expect([a.body.credited, b.body.credited]).toEqual([false, false]);

    const state = await readState();
    expect(state.checkouts[0]).toMatchObject({ status: 'paid', credited: true });
    expect(contributed(state)).toBe(200);
    const purchases = state.sponsorContributions.filter((c) => c.kind === 'purchase');
    expect(purchases).toHaveLength(1);
    expect(purchases[0]).toMatchObject({ campaignId: PANTRY, amountCents: 200, checkoutId: body.checkoutId });
  });

  it('two verifies at the same moment credit exactly once', async () => {
    await signIn();
    const { body } = await createCheckout();
    await stubAction('complete-checkout', body.checkoutId);
    const results = await Promise.all([verify(body.checkoutId), verify(body.checkoutId), verify(body.checkoutId)]);
    expect(results.filter((r) => r.body.credited === true)).toHaveLength(1);
    expect(results.filter((r) => r.body.alreadyCredited === true)).toHaveLength(2);
    expect(contributed(await readState())).toBe(200);
  });

  it('a cancelled stub checkout verifies as cancelled, credits nothing and cannot be completed later', async () => {
    await signIn();
    const { body } = await createCheckout();
    expect((await stubAction('cancel-checkout', body.checkoutId)).body).toEqual({ status: 'cancelled' });
    // Changing the outcome is refused, before and after verify.
    expect((await stubAction('complete-checkout', body.checkoutId)).status).toBe(409);
    const res = await verify(body.checkoutId);
    expect(res.body).toMatchObject({ status: 'cancelled', credited: false, alreadyCredited: false });
    const late = await stubAction('complete-checkout', body.checkoutId);
    expect(late.status).toBe(409);
    expect(late.body.error.code).toBe('CHECKOUT_NOT_PENDING');
    expect((await verify(body.checkoutId)).body).toMatchObject({ status: 'cancelled', credited: false });
    expect(contributed(await readState())).toBe(0);
  });

  it('a paid checkout cannot be completed or cancelled again', async () => {
    await signIn();
    const { body } = await createCheckout();
    await stubAction('complete-checkout', body.checkoutId);
    expect((await stubAction('complete-checkout', body.checkoutId)).status).toBe(200); // same outcome, still pending: idempotent
    await verify(body.checkoutId);
    expect((await stubAction('complete-checkout', body.checkoutId)).status).toBe(409);
    expect((await stubAction('cancel-checkout', body.checkoutId)).status).toBe(409);
    expect((await readState()).checkouts[0]).toMatchObject({ status: 'paid', credited: true });
  });

  it('a checkout id from another session is 404 everywhere', async () => {
    await signIn();
    await signIn('/', OTHER_SESSION);
    const { body } = await createCheckout(OTHER_SESSION);
    await stubAction('complete-checkout', body.checkoutId, OTHER_SESSION);

    const res = await verify(body.checkoutId, SESSION);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect((await stubAction('complete-checkout', body.checkoutId, SESSION)).status).toBe(404);
    expect((await stubAction('cancel-checkout', body.checkoutId, SESSION)).status).toBe(404);
    expect((await verify('no-such-checkout')).status).toBe(404);
    expect((await call(verifyHandler, { method: 'POST', body: {} })).status).toBe(400);
    expect((await call(verifyHandler, { method: 'POST', session: null, body: { checkoutId: body.checkoutId } })).status).toBe(400);

    expect(contributed(await readState(SESSION))).toBe(0);
    expect((await readState(SESSION)).checkouts).toHaveLength(0);
    // The owner can still verify it.
    expect((await verify(body.checkoutId, OTHER_SESSION)).body).toMatchObject({ status: 'paid', credited: true });
  });
});

describe('staging mode', () => {
  function biltMock(opts: { create?: () => Response; read?: () => Response } = {}) {
    const accessToken = fakeToken();
    const launchCode = fakeLaunchCode();
    const mock = mockBilt((c) => {
      // Token and session answers in the shapes staging returned on the first live run (made-up values).
      if (c.url === TOKEN_URL) return jsonRes({ access_token: accessToken, expires_in: 900, refresh_expires_in: 0, token_type: 'Bearer', 'not-before-policy': 0, scope: 'fake-scope' });
      const session = { sessionId: TEST_SESSION_ID, mode: 'hosted', status: 'OPEN', amounts: { subtotalCents: 1200, currency: 'USD' }, expiresAt: '2026-12-13T05:30:00Z' };
      if (c.url === SESSIONS_URL && c.init.method === 'POST') {
        return opts.create ? opts.create() : jsonRes({ data: { ...session, orderId: JSON.parse(c.body).orderId, launchCode, launchCodeExpiresAt: '2026-12-13T05:05:00Z' } });
      }
      if (c.url === `${SESSIONS_URL}/${TEST_SESSION_ID}` && c.init.method === 'GET') return opts.read ? opts.read() : jsonRes({ data: { ...session, orderId: 'set-by-test' } });
      return new Response('unexpected', { status: 599 });
    });
    return { ...mock, accessToken, launchCode, apiCalls: () => mock.calls.filter((c) => c.url !== TOKEN_URL) };
  }

  /** Sign-in is the demo stub in staging too: start, the demo page action, then the callback. */
  async function stagingSignIn(session = SESSION) {
    const { res, state } = await start(`/campaign/${PANTRY}`, session);
    expect(res.body.mode).toBe('staging');
    const stub = await call(stubHandler, { method: 'POST', session, body: { action: 'signin', state } });
    expect(stub.status).toBe(200);
    const url = new URL(stub.body.url);
    expect(url.origin + url.pathname).toBe(`${ORIGIN}/.netlify/functions/bilt-oauth-callback`);
    const done = await call(callbackHandler, { session: null, query: url.search });
    expect(done.status).toBe(302);
    expect(done.headers.get('location')).toBe(`/campaign/${PANTRY}?bilt=connected`);
  }

  it('Connect finishes from the demo sign-in page: start, bilt-stub signin, then the callback connect the member', async () => {
    useStagingEnv();
    biltMock();
    expect((await call(memberHandler)).body).toEqual({ member: null, bilt: { mode: 'staging', label: STAGING_LABEL } });

    const { res, state } = await start(`/campaign/${PANTRY}`);
    expect(res.body.mode).toBe('staging');
    expect(new URL(res.body.url).pathname).toBe('/demo/bilt-signin');

    const stub = await call(stubHandler, { method: 'POST', body: { action: 'signin', state } });
    expect(stub.status).toBe(200);
    expect(stub.body).toEqual({ url: `${ORIGIN}/.netlify/functions/bilt-oauth-callback?code=stub&state=${encodeURIComponent(state)}` });
    expect((await readState()).member).toBeNull(); // the page action connects nobody by itself

    const done = await call(callbackHandler, { session: null, query: new URL(stub.body.url).search });
    expect(done.headers.get('location')).toBe(`/campaign/${PANTRY}?bilt=connected`);
    expect((await call(memberHandler)).body).toEqual({ member: DEMO_MEMBER, bilt: { mode: 'staging', label: STAGING_LABEL } });
    // Sign-in makes no Bilt customer id: the first staging checkout does (guest checkout).
    expect((await readState()).auth.serverOnly?.checkoutCustomerId).toBeUndefined();
  });

  it('the signin action keeps its checks in staging: only this session’s own pending state, POST only, a session header', async () => {
    useStagingEnv();
    const mine = await start('/');
    const theirs = await start('/', OTHER_SESSION);
    for (const state of [theirs.state, '0'.repeat(32), 'garbage', `${SESSION}.${mine.state}`, `${OTHER_SESSION}.${theirs.state}`]) {
      const res = await call(stubHandler, { method: 'POST', body: { action: 'signin', state } });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('BAD_STATE');
    }
    expect((await call(stubHandler, { method: 'POST', body: { action: 'signin' } })).status).toBe(400);
    expect((await call(stubHandler, { method: 'POST', session: null, body: { action: 'signin', state: mine.state } })).status).toBe(400);
    // Anything that is not a readable POST naming `signin` does not exist in staging.
    expect((await call(stubHandler, { method: 'GET' })).status).toBe(404);
    expect((await call(stubHandler, { method: 'POST', rawBody: '{not json' })).status).toBe(404);
    expect((await call(stubHandler, { method: 'POST', rawBody: '["signin"]' })).status).toBe(404);
    expect((await call(stubHandler, { method: 'POST' })).status).toBe(404);
    expect((await call(stubHandler, { method: 'POST', body: { action: ['signin'] } })).status).toBe(404);
    expect((await call(stubHandler, { method: 'POST', body: { action: 'SIGNIN', state: mine.state } })).status).toBe(404);
    expect((await readState()).member).toBeNull();
  });

  it('bilt-stub complete-checkout and cancel-checkout are still 404, and cannot fake a payment', async () => {
    // A stub-mode checkout exists from before the switch.
    await signIn();
    const { body } = await createCheckout();

    useStagingEnv();
    biltMock();
    for (const payload of [
      { action: 'complete-checkout', checkoutId: body.checkoutId },
      { action: 'cancel-checkout', checkoutId: body.checkoutId },
      { action: 'complete-checkout', checkoutId: body.checkoutId, state: (await start('/')).state },
      { action: 'anything' },
      {},
    ]) {
      const res = await call(stubHandler, { method: 'POST', body: payload });
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    }
    expect((await call(stubHandler, { method: 'POST', session: null, body: {} })).status).toBe(404);
    expect((await call(stubHandler, { method: 'POST', session: null, body: { action: 'complete-checkout', checkoutId: body.checkoutId } })).status).toBe(404);
    const state = await readState();
    expect(state.checkouts[0].stubOutcome).toBeUndefined();

    // Even a stub outcome already on file is not honoured by the staging adapter.
    await withState(SESSION, (s) => ({ state: { ...s, checkouts: s.checkouts.map((c) => ({ ...c, stubOutcome: 'paid' as const })) }, result: null }));
    const res = await verify(body.checkoutId);
    expect(res.body).toMatchObject({ status: 'pending', credited: false, alreadyCredited: false });
    expect(contributed(await readState())).toBe(0);
  });

  it('reports the staging label, keeps the member a stub member and never sends server-only values to the browser', async () => {
    useStagingEnv();
    await stagingSignIn();
    const res = await call(memberHandler);
    expect(res.body).toEqual({ member: DEMO_MEMBER, bilt: { mode: 'staging', label: STAGING_LABEL } });
    expect(res.text).not.toContain('serverOnly');
    // After a checkout the session has its guest customer id; it stays on the server.
    biltMock();
    const created = await createCheckout();
    const customerId = (await readState()).auth.serverOnly?.checkoutCustomerId as string;
    expect(customerId).toMatch(/^backed_guest_[0-9a-f]{32}$/);
    const member = await call(memberHandler);
    expect(created.text + member.text).not.toContain(customerId);
    expect(created.text + member.text).not.toContain('serverOnly');
  });

  it('create sends the offer to Bilt, returns the hosted-page redirect and stores no launch code, token or secret', async () => {
    const env = useStagingEnv();
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((n) => vi.spyOn(console, n).mockImplementation(() => undefined));
    await stagingSignIn();
    const bilt = biltMock();
    const res = await createCheckout();
    expect(res.status).toBe(200);
    expect(res.body.mode).toBe('staging');
    expect(res.body.presentation).toEqual({ kind: 'redirect', url: `${CHECKOUT_HOST}/checkout/${TEST_SESSION_ID}#launchCode=${bilt.launchCode}` });
    expect(res.headers.get('cache-control')).toBe('no-store');

    const sent = JSON.parse(bilt.apiCalls()[0].body);
    const state = await readState();
    // Shared credentials: our order id and idempotency key carry our own prefix.
    expect(sent.orderId).toBe(`backed-${res.body.checkoutId}`);
    expect(bilt.apiCalls()[0].headers.get('idempotency-key')).toBe(`backed-checkout-${res.body.checkoutId}`);
    // The guest customer id is made by the first checkout, not by sign-in.
    expect(sent.integratorCustomerId).toMatch(/^backed_guest_[0-9a-f]{32}$/);
    expect(sent.integratorCustomerId).toBe(state.auth.serverOnly?.checkoutCustomerId);
    expect(res.text).not.toContain(sent.integratorCustomerId);
    expect(sent.lineItems).toEqual([
      { integratorSkuId: `backed-bag-${PANTRY}`, title: '$12 holiday grocery bag', lineItemType: 'PRODUCT', quantity: 1, unitPriceCents: 1200, amountCents: 1200, currency: 'USD' },
    ]);
    const returnUrl = `${ORIGIN}/campaign/${PANTRY}?checkout=${res.body.checkoutId}`;
    expect(sent.redirectOverrides).toEqual({ paymentSuccess: returnUrl, sessionExpired: returnUrl, sessionCancel: returnUrl });

    expect(state.checkouts[0]).toMatchObject({ id: res.body.checkoutId, status: 'pending', credited: false, mode: 'staging', providerRef: TEST_SESSION_ID, amountCents: 1200 });

    const stored = `${currentStore.writes.join('\n')}\n${await currentStore.dump()}`;
    const logged = JSON.stringify(spies.flatMap((s) => s.mock.calls));
    for (const secret of [bilt.launchCode, bilt.accessToken, env.BILT_CLIENT_SECRET, env.BILT_CLIENT_ID]) {
      expect(stored).not.toContain(secret);
      expect(logged).not.toContain(secret);
    }
    expect(stored).not.toContain('launchCode');
    // Only the create response carries the launch code; nothing else sent to the browser does.
    expect((await call(memberHandler)).text).not.toContain(bilt.launchCode);
    expect((await verify(res.body.checkoutId)).text).not.toContain(bilt.launchCode);
  });

  it('registers nothing when Bilt refuses the session, and tells the browser only a code', async () => {
    const env = useStagingEnv();
    await stagingSignIn();
    const bilt = biltMock({
      create: () => jsonRes({ error: { source: 'checkout-svc', code: 'CUSTOMER_NOT_FOUND', message: 'BODY_TEXT_MARKER', retry: false, requestId: 'request_test_1' } }, 404),
    });
    const res = await createCheckout();
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('BILT_CUSTOMER_NOT_FOUND');
    expect(res.text).not.toContain('BODY_TEXT_MARKER');
    expect(res.text).not.toContain(bilt.accessToken);
    expect(res.text).not.toContain(env.BILT_CLIENT_SECRET);
    expect((await readState()).checkouts).toHaveLength(0);
  });

  it('guest checkout does not depend on the staging sign-in: a member connected in stub mode can buy, and the guest id is made once and reused', async () => {
    await signIn(); // connected while still in stub mode: sign-in left no customer id
    expect((await readState()).auth.serverOnly?.checkoutCustomerId).toBeUndefined();
    useStagingEnv();
    // Another server-only key (as a sign-in may keep) must survive the first checkout.
    await withState(SESSION, (state) => ({ state: { ...state, auth: { ...state.auth, serverOnly: { ...state.auth.serverOnly, keptMarker: 'kept' } } }, result: null }));
    const bilt = biltMock();

    const first = await createCheckout();
    expect(first.status).toBe(200);
    const afterFirst = await readState();
    const guestId = afterFirst.auth.serverOnly?.checkoutCustomerId as string;
    expect(guestId).toMatch(/^backed_guest_[0-9a-f]{32}$/);
    expect(afterFirst.auth.serverOnly?.keptMarker).toBe('kept');

    const second = await createCheckout();
    expect(second.status).toBe(200);
    expect((await readState()).auth.serverOnly).toEqual(afterFirst.auth.serverOnly);
    expect(bilt.apiCalls().map((c) => JSON.parse(c.body).integratorCustomerId)).toEqual([guestId, guestId]);
    expect(first.text + second.text + (await call(memberHandler)).text).not.toContain(guestId);

    // Another demo session gets its own id.
    await stagingSignIn(OTHER_SESSION);
    expect((await createCheckout(OTHER_SESSION)).status).toBe(200);
    const otherId = (await readState(OTHER_SESSION)).auth.serverOnly?.checkoutCustomerId as string;
    expect(otherId).toMatch(/^backed_guest_[0-9a-f]{32}$/);
    expect(otherId).not.toBe(guestId);
  });

  it('still needs a connected member before a staging checkout, and makes no guest id without one', async () => {
    useStagingEnv();
    const bilt = biltMock();
    const res = await createCheckout();
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('NOT_CONNECTED');
    expect(bilt.calls).toHaveLength(0);
    const state = await readState();
    expect(state.checkouts).toHaveLength(0);
    expect(state.auth.serverOnly?.checkoutCustomerId).toBeUndefined();
  });

  it('sends BILT_INTEGRATOR_CUSTOMER_ID instead of a guest id when it is set, and mints nothing', async () => {
    useStagingEnv();
    vi.stubEnv('BILT_INTEGRATOR_CUSTOMER_ID', 'known_customer_fake_123');
    await stagingSignIn();
    const bilt = biltMock();
    expect((await createCheckout()).status).toBe(200);
    expect(JSON.parse(bilt.apiCalls()[0].body).integratorCustomerId).toBe('known_customer_fake_123');
    expect((await readState()).auth.serverOnly?.checkoutCustomerId).toBeUndefined();
  });

  it('after a 4xx from create nothing is registered, and the next attempt uses a fresh checkout id, order id and idempotency key', async () => {
    useStagingEnv();
    await stagingSignIn();
    let refuse = true;
    const launchCode = fakeLaunchCode();
    const bilt = biltMock({
      create: () =>
        refuse
          ? jsonRes({ error: { source: 'checkout-svc', code: 'BAD_REQUEST', message: 'BODY_TEXT_MARKER', retry: false, requestId: 'request_test_2' } }, 400)
          : jsonRes({ data: { sessionId: TEST_SESSION_ID, mode: 'hosted', status: 'OPEN', orderId: JSON.parse(bilt.apiCalls().at(-1)!.body).orderId, amounts: { subtotalCents: 1200, currency: 'USD' }, launchCode } }),
    });
    const refused = await createCheckout();
    expect(refused.status).toBe(502);
    expect(refused.body.error.code).toBe('BILT_BAD_REQUEST');
    expect(refused.text).not.toContain('BODY_TEXT_MARKER');
    expect((await readState()).checkouts).toHaveLength(0);

    refuse = false;
    const ok = await createCheckout();
    expect(ok.status).toBe(200);
    const [first, second] = bilt.apiCalls();
    const orderIds = [JSON.parse(first.body).orderId, JSON.parse(second.body).orderId];
    expect(orderIds[1]).toBe(`backed-${ok.body.checkoutId}`);
    expect(orderIds[0]).toMatch(/^backed-[0-9a-f-]{36}$/);
    expect(orderIds[0]).not.toBe(orderIds[1]);
    expect(first.headers.get('idempotency-key')).not.toBe(second.headers.get('idempotency-key'));
    expect(second.headers.get('idempotency-key')).toBe(`backed-checkout-${ok.body.checkoutId}`);
    const state = await readState();
    expect(state.checkouts.map((c) => c.id)).toEqual([ok.body.checkoutId]);
    expect(JSON.stringify(state)).not.toContain(orderIds[0].slice('backed-'.length));
  });

  it('verify polls the session: OPEN stays pending, COMPLETED with a payment id credits once', async () => {
    useStagingEnv();
    await stagingSignIn();
    let session: Record<string, unknown> = { status: 'OPEN' };
    let checkoutId = '';
    const bilt = biltMock({
      read: () =>
        jsonRes({ data: { sessionId: TEST_SESSION_ID, mode: 'hosted', orderId: `backed-${checkoutId}`, amounts: { subtotalCents: 1200, currency: 'USD' }, expiresAt: '2026-12-13T06:00:00Z', ...session } }),
    });
    checkoutId = (await createCheckout()).body.checkoutId;

    expect((await verify(checkoutId, SESSION, { status: 'paid' })).body).toMatchObject({ status: 'pending', credited: false, alreadyCredited: false });
    session = { status: 'COMPLETED' }; // no payment id yet: not proof of payment
    expect((await verify(checkoutId)).body).toMatchObject({ status: 'pending', credited: false });
    expect(contributed(await readState())).toBe(0);

    session = { status: 'COMPLETED', checkoutPaymentId: TEST_PAYMENT_ID };
    const paid = await verify(checkoutId);
    expect(paid.body).toMatchObject({ status: 'paid', credited: true, alreadyCredited: false });
    expect(contributed(await readState())).toBe(200);

    const readsSoFar = bilt.apiCalls().filter((c) => c.init.method === 'GET').length;
    session = { status: 'REVERSED', checkoutPaymentId: TEST_PAYMENT_ID };
    const again = await verify(checkoutId);
    expect(again.body).toMatchObject({ status: 'paid', credited: false, alreadyCredited: true });
    // A final status is not asked about again.
    expect(bilt.apiCalls().filter((c) => c.init.method === 'GET')).toHaveLength(readsSoFar);
    expect(contributed(await readState())).toBe(200);
  });

  it('verify changes nothing when Bilt cannot be read', async () => {
    useStagingEnv();
    await stagingSignIn();
    biltMock({ read: () => jsonRes({ error: { code: 'SESSION_NOT_FOUND', message: 'm', retry: false, requestId: 'r' } }, 404) });
    const { body } = await createCheckout();
    const res = await verify(body.checkoutId);
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('BILT_SESSION_NOT_FOUND');
    const state = await readState();
    expect(state.checkouts[0]).toMatchObject({ status: 'pending', credited: false });
    expect(contributed(state)).toBe(0);
  });

  it('verify uses a verified webhook outcome before polling', async () => {
    const keys = makeWebhookKeys();
    useStagingEnv({ BILT_WEBHOOK_PUBLIC_KEY: keys.publicKey });
    await stagingSignIn();
    const bilt = biltMock({ read: () => new Response('the read must not be needed', { status: 599 }) });
    const { body } = await createCheckout();

    const deliver = async (event: string) => {
      const id = webhookId();
      const ts = Math.floor(Date.now() / 1000);
      return call(webhookHandler, {
        method: 'POST',
        session: null,
        rawBody: event,
        headers: { 'webhook-id': id, 'webhook-timestamp': String(ts), 'webhook-signature': keys.signHeader(id, ts, event) },
      });
    };
    // A completed event for some other order on the same session id must not pay this checkout.
    await deliver(sessionEvent({ orderId: 'c0ffee00-0000-4000-8000-00000000beef' }));
    expect((await verify(body.checkoutId)).status).toBe(502); // falls to the read, which fails: nothing credited
    expect(contributed(await readState())).toBe(0);

    expect((await deliver(sessionEvent({ orderId: `backed-${body.checkoutId}`, timestamp: '2026-12-13T05:30:00.000Z' }))).status).toBe(200);
    const readsBefore = bilt.apiCalls().filter((c) => c.init.method === 'GET').length;
    const res = await verify(body.checkoutId);
    expect(res.body).toMatchObject({ status: 'paid', credited: true, alreadyCredited: false });
    expect(bilt.apiCalls().filter((c) => c.init.method === 'GET')).toHaveLength(readsBefore);
    expect((await verify(body.checkoutId)).body).toMatchObject({ status: 'paid', credited: false, alreadyCredited: true });
    expect(contributed(await readState())).toBe(200);
  });

  it('a webhook for an unsigned or forged delivery never pays a checkout', async () => {
    const keys = makeWebhookKeys();
    const forger = makeWebhookKeys();
    useStagingEnv({ BILT_WEBHOOK_PUBLIC_KEY: keys.publicKey });
    await stagingSignIn();
    let orderId = '';
    biltMock({
      read: () =>
        jsonRes({ data: { sessionId: TEST_SESSION_ID, mode: 'hosted', status: 'OPEN', orderId, amounts: { subtotalCents: 1200, currency: 'USD' }, expiresAt: '2026-12-13T06:00:00Z' } }),
    });
    const { body } = await createCheckout();
    orderId = `backed-${body.checkoutId}`;
    const event = sessionEvent({ orderId });
    const id = webhookId();
    const ts = Math.floor(Date.now() / 1000);
    const forged = await call(webhookHandler, {
      method: 'POST',
      session: null,
      rawBody: event,
      headers: { 'webhook-id': id, 'webhook-timestamp': String(ts), 'webhook-signature': forger.signHeader(id, ts, event) },
    });
    expect(forged.status).toBe(401);
    expect((await verify(body.checkoutId)).body).toMatchObject({ status: 'pending', credited: false });
    expect(contributed(await readState())).toBe(0);
  });
});
