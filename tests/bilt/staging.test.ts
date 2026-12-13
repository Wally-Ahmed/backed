import { describe, expect, it, vi } from 'vitest';
import { biltConfigDetails, getBiltAdapter } from '../../netlify/functions/_lib/bilt/adapter';
import { setBiltTimeoutForTests } from '../../netlify/functions/_lib/bilt/http';
import { CHECKOUT_CUSTOMER_KEY, ensureCheckoutCustomerId, mapSessionStatus, orderIdFor, resetBiltTokenCacheForTests } from '../../netlify/functions/_lib/bilt/staging';
import type { BiltRecordedOutcome } from '../../netlify/functions/_lib/bilt/webhook';
import type { Checkout, Member } from '../../shared/types';
import {
  API_BASE,
  CHECKOUT_HOST,
  fakeLaunchCode,
  fakeToken,
  installIsolation,
  jsonRes,
  mockBilt,
  SESSIONS_URL,
  stagingValues,
  TEST_PAYMENT_ID,
  TEST_SESSION_ID,
  TOKEN_URL,
  type BiltCall,
} from './harness';

installIsolation();

const MEMBER: Member = { id: 'demo-member', mode: 'stub', fieldLabel: 'Points balance (demo)', fieldValue: '12,400 pts', pointsBalance: 12400 };
const CHECKOUT_ID = 'c0ffee00-0000-4000-8000-000000000001';
const ORDER_ID = `backed-${CHECKOUT_ID}`; // what we send as Bilt's `orderId`
const CUSTOMER = 'backed_guest_0123456789abcdef0123456789abcdef';
const APP_ORIGIN = 'http://localhost:5283';

function createCtx(patch: Record<string, unknown> = {}) {
  return {
    origin: APP_ORIGIN,
    checkoutId: CHECKOUT_ID,
    campaignId: 'christopher-street-pantry',
    itemName: '$12 holiday grocery bag',
    amountCents: 1200,
    returnUrl: `${APP_ORIGIN}/campaign/christopher-street-pantry?checkout=${CHECKOUT_ID}`,
    member: MEMBER,
    serverOnly: { [CHECKOUT_CUSTOMER_KEY]: CUSTOMER },
    ...patch,
  };
}

function stagingCheckout(patch: Partial<Checkout> = {}): Checkout {
  return {
    id: CHECKOUT_ID,
    campaignId: 'christopher-street-pantry',
    memberId: 'demo-member',
    amountCents: 1200,
    status: 'pending',
    credited: false,
    mode: 'staging',
    createdAt: '2026-12-13T05:00:00.000Z',
    providerRef: TEST_SESSION_ID,
    ...patch,
  };
}

// The session as staging returned it on the first live run (Sun 12/13/2026,
// about 1:40 AM ET), with made-up values: these keys and no others on a read of
// an OPEN session; the create answer adds `launchCode` and `launchCodeExpiresAt`.
// The session lasted 30 minutes and the launch code 5.
function sessionBody(patch: Record<string, unknown> = {}) {
  return {
    data: {
      sessionId: TEST_SESSION_ID,
      mode: 'hosted',
      status: 'OPEN',
      orderId: ORDER_ID,
      amounts: { subtotalCents: 1200, currency: 'USD' },
      expiresAt: '2026-12-13T05:30:00Z',
      ...patch,
    },
  };
}

// The token answer as staging returned it on that run (made-up values): a
// Keycloak client-credentials response with a 900 second lifetime.
function tokenBody(accessToken: string) {
  return { access_token: accessToken, expires_in: 900, refresh_expires_in: 0, token_type: 'Bearer', 'not-before-policy': 0, scope: 'fake-scope-a fake-scope-b' };
}

/** Routes the three calls the staging adapter can make. */
function biltRoutes(opts: {
  token?: (call: BiltCall) => Response;
  create?: (call: BiltCall) => Response;
  read?: (call: BiltCall) => Response;
  accessToken?: string;
  launchCode?: string;
}) {
  const accessToken = opts.accessToken ?? fakeToken();
  const launchCode = opts.launchCode ?? fakeLaunchCode();
  const mock = mockBilt((call) => {
    if (call.url === TOKEN_URL) return opts.token ? opts.token(call) : jsonRes(tokenBody(accessToken));
    if (call.url === SESSIONS_URL && call.init.method === 'POST') {
      return opts.create
        ? opts.create(call)
        : jsonRes(sessionBody({ orderId: JSON.parse(call.body).orderId, launchCode, launchCodeExpiresAt: '2026-12-13T05:05:00Z' }));
    }
    if (call.url.startsWith(`${SESSIONS_URL}/`) && call.init.method === 'GET') {
      return opts.read ? opts.read(call) : jsonRes(sessionBody());
    }
    return new Response('unexpected call', { status: 599 });
  });
  const tokenCalls = () => mock.calls.filter((c) => c.url === TOKEN_URL);
  const apiCalls = () => mock.calls.filter((c) => c.url !== TOKEN_URL);
  return { ...mock, accessToken, launchCode, tokenCalls, apiCalls };
}

function consoleSpies() {
  return (['log', 'info', 'warn', 'error', 'debug'] as const).map((name) => vi.spyOn(console, name).mockImplementation(() => undefined));
}
function printed(spies: ReturnType<typeof consoleSpies>): string {
  return JSON.stringify(spies.flatMap((spy) => spy.mock.calls.map((args) => args.map((a) => (a instanceof Error ? `${a.message} ${a.stack}` : a)))));
}

describe('staging: access token', () => {
  it('requests a client-credentials token exactly as the spec example does', async () => {
    const env = stagingValues();
    const bilt = biltRoutes({});
    await getBiltAdapter(env).createCheckout(createCtx());

    expect(bilt.tokenCalls()).toHaveLength(1);
    const token = bilt.tokenCalls()[0];
    expect(token.url).toBe(TOKEN_URL);
    expect(token.init.method).toBe('POST');
    expect(token.headers.get('content-type')).toBe('application/x-www-form-urlencoded');
    expect(token.headers.get('authorization')).toBeNull();
    const form = new URLSearchParams(token.body);
    expect(Object.fromEntries(form)).toEqual({
      grant_type: 'client_credentials',
      client_id: env.BILT_CLIENT_ID,
      client_secret: env.BILT_CLIENT_SECRET,
    });
    expect([...form.keys()]).toEqual(['grant_type', 'client_id', 'client_secret']); // no scope, no audience
    expect(token.init.redirect).toBe('error');
    // The secret goes to the token endpoint only.
    for (const call of bilt.apiCalls()) expect(`${call.url} ${call.body} ${JSON.stringify([...call.headers])}`).not.toContain(env.BILT_CLIENT_SECRET);
  });

  it('caches the token and refreshes shortly before expires_in', async () => {
    const env = stagingValues();
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const bilt = biltRoutes({ token: () => jsonRes({ access_token: fakeToken(), expires_in: 900 }) });
    const adapter = getBiltAdapter(env);

    await adapter.getCheckoutStatus({ checkout: stagingCheckout() });
    await adapter.getCheckoutStatus({ checkout: stagingCheckout() });
    expect(bilt.tokenCalls()).toHaveLength(1);

    now.mockReturnValue(1_000_000 + 869_000); // 14 min 29 s: still inside (900 s - 30 s)
    await adapter.getCheckoutStatus({ checkout: stagingCheckout() });
    expect(bilt.tokenCalls()).toHaveLength(1);

    now.mockReturnValue(1_000_000 + 871_000); // inside the 30 s refresh margin
    await adapter.getCheckoutStatus({ checkout: stagingCheckout() });
    expect(bilt.tokenCalls()).toHaveLength(2);
  });

  it('assumes a short 5 minute lifetime when the response has no expires_in', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(5_000_000);
    const bilt = biltRoutes({ token: () => jsonRes({ access_token: fakeToken() }) });
    const adapter = getBiltAdapter(stagingValues());
    await adapter.getCheckoutStatus({ checkout: stagingCheckout() });
    now.mockReturnValue(5_000_000 + 269_000);
    await adapter.getCheckoutStatus({ checkout: stagingCheckout() });
    expect(bilt.tokenCalls()).toHaveLength(1);
    now.mockReturnValue(5_000_000 + 271_000);
    await adapter.getCheckoutStatus({ checkout: stagingCheckout() });
    expect(bilt.tokenCalls()).toHaveLength(2);
  });

  it('re-mints once when the API answers 401, then gives up', async () => {
    let reads = 0;
    const bilt = biltRoutes({
      token: () => jsonRes({ access_token: fakeToken(), expires_in: 900 }),
      read: () => {
        reads += 1;
        return reads === 1
          ? jsonRes({ error: { code: 'PARTNER_AUTHENTICATION_REQUIRED', message: 'expired', retry: false, requestId: 'request_test_1' } }, 401)
          : jsonRes(sessionBody());
      },
    });
    const adapter = getBiltAdapter(stagingValues());
    expect(await adapter.getCheckoutStatus({ checkout: stagingCheckout() })).toBe('pending');
    expect(bilt.tokenCalls()).toHaveLength(2);
    expect(bilt.apiCalls()).toHaveLength(2);
    expect(bilt.apiCalls()[0].headers.get('authorization')).not.toBe(bilt.apiCalls()[1].headers.get('authorization'));

    const always401 = biltRoutes({
      read: () => jsonRes({ error: { code: 'PARTNER_AUTHENTICATION_REQUIRED', message: 'no', retry: false, requestId: 'request_test_2' } }, 401),
    });
    await expect(getBiltAdapter(stagingValues()).getCheckoutStatus({ checkout: stagingCheckout() })).rejects.toMatchObject({
      name: 'BiltError',
      code: 'PARTNER_AUTHENTICATION_REQUIRED',
      httpStatus: 401,
    });
    expect(always401.apiCalls()).toHaveLength(2);
  });

  it('fails with a local code and no secret when the token request is refused', async () => {
    const env = stagingValues();
    const spies = consoleSpies();
    const bilt = biltRoutes({ token: () => jsonRes({ error: 'invalid_client', error_description: `bad secret ${env.BILT_CLIENT_SECRET}` }, 401) });
    const err = await getBiltAdapter(env).createCheckout(createCtx()).catch((e) => e);
    expect(err).toMatchObject({ name: 'BiltError', code: 'BILT_TOKEN_REQUEST_FAILED', httpStatus: 401 });
    expect(`${err.message} ${err.stack}`).not.toContain(env.BILT_CLIENT_SECRET);
    expect(printed(spies)).not.toContain(env.BILT_CLIENT_SECRET);
    expect(bilt.apiCalls()).toHaveLength(0);
  });

  it('rejects a token response without an access token', async () => {
    biltRoutes({ token: () => jsonRes({ token_type: 'Bearer' }) });
    await expect(getBiltAdapter(stagingValues()).createCheckout(createCtx())).rejects.toMatchObject({ code: 'BILT_BAD_RESPONSE' });
  });
});

describe('staging: create checkout session', () => {
  it('posts the spec path, headers and body, and nothing else', async () => {
    const bilt = biltRoutes({});
    await getBiltAdapter(stagingValues()).createCheckout(createCtx());

    expect(bilt.apiCalls()).toHaveLength(1);
    const create = bilt.apiCalls()[0];
    expect(create.url).toBe(`${API_BASE}/partner/checkout/v1/checkout-sessions`);
    expect(create.init.method).toBe('POST');
    expect([...create.headers.keys()].sort()).toEqual(['authorization', 'content-type', 'idempotency-key']);
    expect(create.headers.get('authorization')).toBe(`Bearer ${bilt.accessToken}`);
    expect(create.headers.get('content-type')).toBe('application/json');
    expect(create.headers.get('idempotency-key')).toBe(`backed-checkout-${CHECKOUT_ID}`);
    expect(create.init.redirect).toBe('error');

    const returnUrl = `${APP_ORIGIN}/campaign/christopher-street-pantry?checkout=${CHECKOUT_ID}`;
    expect(JSON.parse(create.body)).toEqual({
      integratorCustomerId: CUSTOMER,
      orderId: ORDER_ID,
      lineItems: [
        {
          integratorSkuId: 'backed-bag-christopher-street-pantry',
          title: '$12 holiday grocery bag',
          lineItemType: 'PRODUCT',
          quantity: 1,
          unitPriceCents: 1200,
          amountCents: 1200,
          currency: 'USD',
        },
      ],
      // All three pages the spec defines (checkout-sdk.yml:2783-2795), the same return URL for each.
      redirectOverrides: { paymentSuccess: returnUrl, sessionExpired: returnUrl, sessionCancel: returnUrl },
    });
  });

  it('keeps the idempotency key stable per checkout and the line amount equal to quantity x unit price', async () => {
    const bilt = biltRoutes({});
    const adapter = getBiltAdapter(stagingValues());
    await adapter.createCheckout(createCtx({ amountCents: 4999 }));
    await adapter.createCheckout(createCtx({ amountCents: 4999 }));
    await adapter.createCheckout(createCtx({ amountCents: 4999, checkoutId: 'c0ffee00-0000-4000-8000-000000000002' }));
    const keys = bilt.apiCalls().map((c) => c.headers.get('idempotency-key'));
    expect(keys[0]).toBe(keys[1]);
    expect(keys[2]).not.toBe(keys[0]);
    for (const call of bilt.apiCalls()) {
      const [item] = JSON.parse(call.body).lineItems;
      expect(item.amountCents).toBe(item.quantity * item.unitPriceCents);
      expect(item.amountCents).toBe(4999);
    }
  });

  it('returns a redirect to the hosted page with the launch code only in the fragment', async () => {
    const bilt = biltRoutes({});
    const out = await getBiltAdapter(stagingValues()).createCheckout(createCtx());
    expect(out.providerRef).toBe(TEST_SESSION_ID);
    expect(out.presentation).toEqual({ kind: 'redirect', url: `${CHECKOUT_HOST}/checkout/${TEST_SESSION_ID}#launchCode=${bilt.launchCode}` });
    const url = new URL((out.presentation as { url: string }).url);
    expect(url.search).toBe('');
    expect(url.origin + url.pathname).not.toContain(bilt.launchCode);
    expect(url.hash).toBe(`#launchCode=${bilt.launchCode}`);
    expect(JSON.stringify({ providerRef: out.providerRef })).not.toContain(bilt.launchCode);
  });

  it('builds the redirect overrides from BILT_REDIRECT_BASE_URL when set', async () => {
    const bilt = biltRoutes({});
    await getBiltAdapter(stagingValues({ BILT_REDIRECT_BASE_URL: 'https://backed-demo.invalid/' })).createCheckout(
      createCtx({ origin: 'http://127.0.0.1:5283', returnUrl: `http://127.0.0.1:5283/campaign/x?checkout=${CHECKOUT_ID}` }),
    );
    const url = `https://backed-demo.invalid/campaign/x?checkout=${CHECKOUT_ID}`;
    expect(JSON.parse(bilt.apiCalls()[0].body).redirectOverrides).toEqual({ paymentSuccess: url, sessionExpired: url, sessionCancel: url });
  });

  it('omits the redirect overrides when our URL does not fit the spec pattern', async () => {
    const bilt = biltRoutes({});
    const adapter = getBiltAdapter(stagingValues());
    for (const origin of ['http://127.0.0.1:5283', 'http://backed-demo.invalid', 'http://localhost.evil.invalid']) {
      await adapter.createCheckout(createCtx({ origin, returnUrl: `${origin}/campaign/x?checkout=${CHECKOUT_ID}` }));
    }
    for (const call of bilt.apiCalls()) {
      expect(Object.keys(JSON.parse(call.body)).sort()).toEqual(['integratorCustomerId', 'lineItems', 'orderId']);
      expect(call.body).not.toContain('redirectOverrides');
      expect(call.body).not.toContain('sessionExpired');
    }
  });

  it('caps the title at 100 characters', async () => {
    const bilt = biltRoutes({});
    await getBiltAdapter(stagingValues()).createCheckout(createCtx({ itemName: 'x'.repeat(140) }));
    expect(JSON.parse(bilt.apiCalls()[0].body).lineItems[0].title).toHaveLength(100);
  });

  it('refuses to call Bilt without a valid customer id, amount or title', async () => {
    const bilt = biltRoutes({});
    const adapter = getBiltAdapter(stagingValues());
    // The id minted at sign-in (`integratorCustomerId`) is not what the checkout uses.
    const unusable = [undefined, {}, { integratorCustomerId: CUSTOMER }, ...['', 'has space', 'x'.repeat(65), 42].map((v) => ({ [CHECKOUT_CUSTOMER_KEY]: v }))];
    for (const serverOnly of unusable) {
      await expect(adapter.createCheckout(createCtx({ serverOnly }))).rejects.toMatchObject({ code: 'BILT_INVALID_CHECKOUT' });
    }
    for (const amountCents of [0, -5, 12.5, Number.NaN]) {
      await expect(adapter.createCheckout(createCtx({ amountCents }))).rejects.toMatchObject({ code: 'BILT_INVALID_CHECKOUT' });
    }
    await expect(adapter.createCheckout(createCtx({ itemName: '   ' }))).rejects.toMatchObject({ code: 'BILT_INVALID_CHECKOUT' });
    expect(bilt.calls).toHaveLength(0);
  });

  it('fails when Bilt returns no launch code or an unusable session', async () => {
    const adapter = getBiltAdapter(stagingValues());
    biltRoutes({ create: () => jsonRes(sessionBody()) }); // replay after the launch was consumed
    await expect(adapter.createCheckout(createCtx())).rejects.toMatchObject({ code: 'BILT_LAUNCH_UNAVAILABLE' });
    biltRoutes({ create: () => jsonRes(sessionBody({ launchCode: 'lc_too_short' })) });
    await expect(adapter.createCheckout(createCtx())).rejects.toMatchObject({ code: 'BILT_LAUNCH_UNAVAILABLE' });
    biltRoutes({ create: () => jsonRes(sessionBody({ sessionId: '../../evil', launchCode: fakeLaunchCode() })) });
    await expect(adapter.createCheckout(createCtx())).rejects.toMatchObject({ code: 'BILT_BAD_RESPONSE' });
    biltRoutes({ create: () => jsonRes(sessionBody({ orderId: 'someone-elses-order', launchCode: fakeLaunchCode() })) });
    await expect(adapter.createCheckout(createCtx())).rejects.toMatchObject({ code: 'BILT_SESSION_MISMATCH' });
    biltRoutes({ create: () => new Response('not json', { status: 200 }) });
    await expect(adapter.createCheckout(createCtx())).rejects.toMatchObject({ code: 'BILT_BAD_RESPONSE' });
  });
});

describe('staging: the answers seen on the first live staging run', () => {
  it('takes the 900 second lifetime from the token answer and sends the token as a Bearer header', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(9_000_000);
    const bilt = biltRoutes({});
    const adapter = getBiltAdapter(stagingValues());
    await adapter.createCheckout(createCtx());
    now.mockReturnValue(9_000_000 + 869_000); // inside 900 s minus the 30 s margin
    await adapter.getCheckoutStatus({ checkout: stagingCheckout() });
    expect(bilt.tokenCalls()).toHaveLength(1);
    for (const call of bilt.apiCalls()) expect(call.headers.get('authorization')).toBe(`Bearer ${bilt.accessToken}`);
  });

  it('accepts the create answer (OPEN, our order id echoed, launch code) and reads the unpaid session as pending', async () => {
    const launchCode = fakeLaunchCode();
    biltRoutes({
      // Exactly the keys staging sent: no checkout URL, no checkoutPaymentId.
      create: () => jsonRes(sessionBody({ launchCode, launchCodeExpiresAt: '2026-12-13T05:05:00Z' })),
      read: () => jsonRes(sessionBody()),
    });
    const adapter = getBiltAdapter(stagingValues());
    const out = await adapter.createCheckout(createCtx());
    expect(out).toEqual({
      presentation: { kind: 'redirect', url: `${CHECKOUT_HOST}/checkout/${TEST_SESSION_ID}#launchCode=${launchCode}` },
      providerRef: TEST_SESSION_ID,
    });
    expect(await adapter.getCheckoutStatus({ checkout: stagingCheckout() })).toBe('pending');
  });

  it('reports the token failure staging gave for a wrong client id (401 invalid_client) as a local code', async () => {
    biltRoutes({ token: () => jsonRes({ error: 'invalid_client', error_description: 'FAKE description' }, 401) });
    await expect(getBiltAdapter(stagingValues()).createCheckout(createCtx())).rejects.toMatchObject({ code: 'BILT_TOKEN_REQUEST_FAILED', httpStatus: 401 });
  });
});

describe('staging: ids on credentials shared by every team', () => {
  it('prefixes the order id and the idempotency key with our own name', async () => {
    expect(orderIdFor(CHECKOUT_ID)).toBe(`backed-${CHECKOUT_ID}`);
    expect(orderIdFor(CHECKOUT_ID)).toMatch(/^[A-Za-z0-9_.:~-]{1,255}$/);
    const bilt = biltRoutes({});
    await getBiltAdapter(stagingValues()).createCheckout(createCtx());
    const create = bilt.apiCalls()[0];
    expect(JSON.parse(create.body).orderId).toBe(`backed-${CHECKOUT_ID}`);
    expect(create.headers.get('idempotency-key')).toBe(`backed-checkout-${CHECKOUT_ID}`);
  });

  it('refuses a create answer that echoes the bare checkout id instead of our order id', async () => {
    biltRoutes({ create: () => jsonRes(sessionBody({ orderId: CHECKOUT_ID, launchCode: fakeLaunchCode() })) });
    await expect(getBiltAdapter(stagingValues()).createCheckout(createCtx())).rejects.toMatchObject({ code: 'BILT_SESSION_MISMATCH' });
  });
});

describe('staging: guest customer id', () => {
  it('mints backed_guest_<32 hex> once, keeps every other server-only key, and reuses it', () => {
    const first = ensureCheckoutCustomerId({ integratorCustomerId: 'from-sign-in', other: { kept: true } }, {});
    expect(first.minted).toBe(true);
    const id = first.serverOnly?.[CHECKOUT_CUSTOMER_KEY] as string;
    expect(id).toMatch(/^backed_guest_[0-9a-f]{32}$/);
    expect(id).toMatch(/^[A-Za-z0-9_.:~-]{1,64}$/); // integratorCustomerId (checkout-sdk.yml:2716-2720)
    expect(first.serverOnly).toEqual({ integratorCustomerId: 'from-sign-in', other: { kept: true }, [CHECKOUT_CUSTOMER_KEY]: id });

    const again = ensureCheckoutCustomerId(first.serverOnly, {});
    expect(again).toEqual({ serverOnly: first.serverOnly, minted: false });

    const fresh = ensureCheckoutCustomerId(undefined, {});
    expect(fresh.minted).toBe(true);
    expect(fresh.serverOnly?.[CHECKOUT_CUSTOMER_KEY]).not.toBe(id);
    // A stored value that does not fit the spec pattern is replaced.
    expect(ensureCheckoutCustomerId({ [CHECKOUT_CUSTOMER_KEY]: 'has space' }, {}).minted).toBe(true);
  });

  it('mints nothing when BILT_INTEGRATOR_CUSTOMER_ID is set, and sends that value instead', async () => {
    const env = stagingValues({ BILT_INTEGRATOR_CUSTOMER_ID: '  known_customer_fake_123  ' });
    expect(ensureCheckoutCustomerId(undefined, env)).toEqual({ serverOnly: undefined, minted: false });
    const bilt = biltRoutes({});
    const adapter = getBiltAdapter(env);
    expect(adapter.mode).toBe('staging');
    await adapter.createCheckout(createCtx());
    await adapter.createCheckout(createCtx({ serverOnly: undefined }));
    for (const call of bilt.apiCalls()) expect(JSON.parse(call.body).integratorCustomerId).toBe('known_customer_fake_123');
  });

  it('treats a set but unusable BILT_INTEGRATOR_CUSTOMER_ID as a configuration problem, never a silent guest id', async () => {
    const bilt = biltRoutes({});
    for (const bad of ['has space', 'x'.repeat(65), 'semi;colon']) {
      const env = stagingValues({ BILT_INTEGRATOR_CUSTOMER_ID: bad });
      expect(biltConfigDetails(env)).toEqual([{ name: 'BILT_INTEGRATOR_CUSTOMER_ID', problem: 'invalid_customer_id' }]);
      expect(JSON.stringify(biltConfigDetails(env))).not.toContain(bad);
      expect(getBiltAdapter(env).mode).toBe('stub');
    }
    expect(bilt.calls).toHaveLength(0);
  });
});

describe('staging: the three public staging URLs are the default', () => {
  // Written out on purpose, not taken from the harness: these are the defaults under test
  // (docs/bilt/SPEC-NOTES.md section A).
  const SPEC_TOKEN_URL = 'https://staging.biltrewards.com/realms/enterprise-partner/protocol/openid-connect/token';
  const SPEC_API_BASE = 'https://staging.partnerapi.biltrewards.com';
  const SPEC_CHECKOUT_HOST = 'https://staging.biltrewards.com';

  it('needs only BILT_MODE, BILT_CLIENT_ID and BILT_CLIENT_SECRET, and calls exactly the spec hosts', async () => {
    const { BILT_MODE, BILT_CLIENT_ID, BILT_CLIENT_SECRET } = stagingValues();
    for (const blank of [undefined, '', '   ']) {
      const env = { BILT_MODE, BILT_CLIENT_ID, BILT_CLIENT_SECRET, BILT_TOKEN_URL: blank, BILT_API_BASE_URL: blank, BILT_CHECKOUT_HOST: blank };
      expect(biltConfigDetails(env)).toEqual([]);
      const bilt = biltRoutes({});
      const adapter = getBiltAdapter(env);
      expect(adapter.mode).toBe('staging');
      const out = await adapter.createCheckout(createCtx());
      await adapter.getCheckoutStatus({ checkout: stagingCheckout() });
      expect(bilt.tokenCalls().map((c) => c.url)).toEqual([SPEC_TOKEN_URL]);
      expect(bilt.apiCalls().map((c) => c.url)).toEqual([
        `${SPEC_API_BASE}/partner/checkout/v1/checkout-sessions`,
        `${SPEC_API_BASE}/partner/checkout/v1/checkout-sessions/${TEST_SESSION_ID}`,
      ]);
      expect((out.presentation as { url: string }).url.startsWith(`${SPEC_CHECKOUT_HOST}/checkout/${TEST_SESSION_ID}#launchCode=`)).toBe(true);
      resetBiltTokenCacheForTests();
    }
  });

  it('still applies the staging-host allowlist to a URL that is set', () => {
    const { BILT_MODE, BILT_CLIENT_ID, BILT_CLIENT_SECRET } = stagingValues();
    const base = { BILT_MODE, BILT_CLIENT_ID, BILT_CLIENT_SECRET };
    expect(getBiltAdapter({ ...base, BILT_API_BASE_URL: 'https://partnerapi.biltrewards.com' }).mode).toBe('stub');
    expect(biltConfigDetails({ ...base, BILT_API_BASE_URL: 'https://partnerapi.biltrewards.com' })).toEqual([{ name: 'BILT_API_BASE_URL', problem: 'production_host' }]);
    expect(biltConfigDetails({ ...base, BILT_CHECKOUT_HOST: 'https://example.com' })).toEqual([{ name: 'BILT_CHECKOUT_HOST', problem: 'not_staging_host' }]);
    expect(biltConfigDetails({ ...base, BILT_TOKEN_URL: 'http://staging.biltrewards.com/token' })).toEqual([{ name: 'BILT_TOKEN_URL', problem: 'not_https_url' }]);
    expect(getBiltAdapter({ ...base, BILT_CHECKOUT_HOST: 'https://staging.biltrewards.com/' }).mode).toBe('staging');
  });
});

describe('staging: errors, timeout, and what is never logged', () => {
  it('surfaces error.code and the HTTP status, not the response body', async () => {
    const spies = consoleSpies();
    biltRoutes({
      create: () =>
        jsonRes({ error: { source: 'checkout-svc', code: 'CUSTOMER_NOT_FOUND', message: 'BODY_TEXT_MARKER', retry: false, requestId: 'request_test_131' } }, 404),
    });
    const err = await getBiltAdapter(stagingValues()).createCheckout(createCtx()).catch((e) => e);
    expect(err).toMatchObject({ name: 'BiltError', code: 'CUSTOMER_NOT_FOUND', httpStatus: 404, retry: false, requestId: 'request_test_131' });
    expect(err.message).toContain('404');
    expect(err.message).toContain('CUSTOMER_NOT_FOUND');
    expect(`${err.message} ${err.stack}`).not.toContain('BODY_TEXT_MARKER');
    expect(printed(spies)).toBe('[]');
  });

  it('keeps retry=true for transient errors and falls back to a local code without an envelope', async () => {
    const adapter = getBiltAdapter(stagingValues());
    biltRoutes({ create: () => jsonRes({ error: { code: 'PAYMENT_UNAVAILABLE', message: 'm', retry: true, requestId: 'r1' } }, 503) });
    await expect(adapter.createCheckout(createCtx())).rejects.toMatchObject({ code: 'PAYMENT_UNAVAILABLE', httpStatus: 503, retry: true });
    biltRoutes({ create: () => new Response('<html>gateway</html>', { status: 502 }) });
    await expect(adapter.createCheckout(createCtx())).rejects.toMatchObject({ code: 'BILT_HTTP_ERROR', httpStatus: 502, retry: false });
    biltRoutes({ create: () => jsonRes({ error: { code: 'not a code; drop table', message: 'm' } }, 400) });
    await expect(adapter.createCheckout(createCtx())).rejects.toMatchObject({ code: 'BILT_HTTP_ERROR', httpStatus: 400 });
  });

  it('times out a request that never answers', async () => {
    setBiltTimeoutForTests(25);
    const signals: AbortSignal[] = [];
    mockBilt(
      (call) =>
        new Promise<Response>((_resolve, reject) => {
          const signal = call.init.signal as AbortSignal;
          signals.push(signal);
          signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        }),
    );
    const started = Date.now();
    await expect(getBiltAdapter(stagingValues()).createCheckout(createCtx())).rejects.toMatchObject({ name: 'BiltError', code: 'BILT_TIMEOUT' });
    expect(Date.now() - started).toBeLessThan(2000);
    expect(signals[0].aborted).toBe(true);
  });

  it('reports a network failure without the URL or the cause', async () => {
    const env = stagingValues();
    mockBilt(() => {
      throw new TypeError(`fetch failed for ${TOKEN_URL} with ${env.BILT_CLIENT_SECRET}`);
    });
    const err = await getBiltAdapter(env).createCheckout(createCtx()).catch((e) => e);
    expect(err).toMatchObject({ name: 'BiltError', code: 'BILT_NETWORK_ERROR' });
    expect(`${err.message} ${err.stack} ${String(err.cause)}`).not.toContain(env.BILT_CLIENT_SECRET);
    expect(err.message).not.toContain('bilt.invalid');
  });

  it('never logs or throws the launch code, the token or the secret, on success or failure', async () => {
    const env = stagingValues();
    const spies = consoleSpies();
    const secrets: string[] = [env.BILT_CLIENT_SECRET, env.BILT_CLIENT_ID];
    const adapter = getBiltAdapter(env);

    const ok = biltRoutes({});
    secrets.push(ok.launchCode, ok.accessToken);
    await adapter.createCheckout(createCtx());

    const errors: unknown[] = [];
    // Failure paths that have a launch code or token in hand.
    const mismatch = biltRoutes({ create: () => jsonRes(sessionBody({ orderId: 'other', launchCode: secrets[2] })) });
    secrets.push(mismatch.accessToken);
    errors.push(await adapter.createCheckout(createCtx()).catch((e) => e));
    const badSession = biltRoutes({ create: () => jsonRes(sessionBody({ sessionId: 'nope', launchCode: secrets[2] })) });
    secrets.push(badSession.accessToken);
    errors.push(await adapter.createCheckout(createCtx()).catch((e) => e));
    const refused = biltRoutes({ create: (call) => jsonRes({ error: { code: 'BAD_REQUEST', message: `echo ${call.headers.get('authorization')}`, retry: false, requestId: 'r' } }, 400) });
    secrets.push(refused.accessToken);
    errors.push(await adapter.createCheckout(createCtx()).catch((e) => e));

    expect(errors).toHaveLength(3);
    const thrown = errors.map((e) => `${(e as Error).message} ${(e as Error).stack} ${JSON.stringify(e)}`).join('\n');
    const logged = printed(spies);
    for (const secret of secrets) {
      expect(thrown).not.toContain(secret);
      expect(logged).not.toContain(secret);
    }
  });
});

describe('staging: checkout status', () => {
  it.each([
    ['OPEN', false, 'pending'],
    ['OPEN', true, 'pending'],
    ['COMPLETED', true, 'paid'],
    ['COMPLETED', false, 'pending'],
    ['CAPTURED', true, 'paid'],
    ['CAPTURED', false, 'pending'],
    ['CANCELLED', false, 'cancelled'],
    ['EXPIRED', false, 'cancelled'],
    ['FAILED', false, 'failed'],
    ['REVERSED', true, 'failed'],
    ['SOMETHING_NEW', true, 'pending'],
    [undefined, true, 'pending'],
  ])('maps %s (payment id present: %s) to %s', (status, present, expected) => {
    expect(mapSessionStatus(status, present)).toBe(expected);
  });

  it.each([
    ['OPEN', undefined, 'pending'],
    ['COMPLETED', TEST_PAYMENT_ID, 'paid'],
    ['COMPLETED', undefined, 'pending'],
    ['CAPTURED', TEST_PAYMENT_ID, 'paid'],
    ['CANCELLED', undefined, 'cancelled'],
    ['EXPIRED', undefined, 'cancelled'],
    ['FAILED', undefined, 'failed'],
    ['REVERSED', TEST_PAYMENT_ID, 'failed'],
    ['SOMETHING_NEW', TEST_PAYMENT_ID, 'pending'],
  ])('reads the session: %s with checkoutPaymentId %s is %s', async (status, checkoutPaymentId, expected) => {
    const bilt = biltRoutes({ read: () => jsonRes(sessionBody(checkoutPaymentId ? { status, checkoutPaymentId } : { status })) });
    expect(await getBiltAdapter(stagingValues()).getCheckoutStatus({ checkout: stagingCheckout() })).toBe(expected);
    const read = bilt.apiCalls()[0];
    expect(read.url).toBe(`${API_BASE}/partner/checkout/v1/checkout-sessions/${TEST_SESSION_ID}`);
    expect(read.init.method).toBe('GET');
    expect([...read.headers.keys()]).toEqual(['authorization']);
    expect(read.headers.get('authorization')).toBe(`Bearer ${bilt.accessToken}`);
    expect(read.body).toBe('');
  });

  it('does not report paid for a session that is not this checkout', async () => {
    const adapter = getBiltAdapter(stagingValues());
    biltRoutes({ read: () => jsonRes(sessionBody({ status: 'COMPLETED', checkoutPaymentId: TEST_PAYMENT_ID, orderId: 'another-order' })) });
    await expect(adapter.getCheckoutStatus({ checkout: stagingCheckout() })).rejects.toMatchObject({ code: 'BILT_SESSION_MISMATCH' });
    // Another team's order that happens to reuse our checkout id without our prefix.
    biltRoutes({ read: () => jsonRes(sessionBody({ status: 'COMPLETED', checkoutPaymentId: TEST_PAYMENT_ID, orderId: CHECKOUT_ID })) });
    await expect(adapter.getCheckoutStatus({ checkout: stagingCheckout() })).rejects.toMatchObject({ code: 'BILT_SESSION_MISMATCH' });
    biltRoutes({ read: () => jsonRes(sessionBody({ status: 'COMPLETED', checkoutPaymentId: TEST_PAYMENT_ID, amounts: { subtotalCents: 1, currency: 'USD' } })) });
    await expect(adapter.getCheckoutStatus({ checkout: stagingCheckout() })).rejects.toMatchObject({ code: 'BILT_SESSION_MISMATCH' });
    biltRoutes({ read: () => jsonRes(sessionBody({ status: 'COMPLETED', checkoutPaymentId: TEST_PAYMENT_ID, amounts: undefined })) });
    await expect(adapter.getCheckoutStatus({ checkout: stagingCheckout() })).rejects.toMatchObject({ code: 'BILT_SESSION_MISMATCH' });
  });

  it('surfaces a Bilt error on the read instead of guessing a status', async () => {
    biltRoutes({ read: () => jsonRes({ error: { code: 'SESSION_NOT_FOUND', message: 'm', retry: false, requestId: 'r' } }, 404) });
    await expect(getBiltAdapter(stagingValues()).getCheckoutStatus({ checkout: stagingCheckout() })).rejects.toMatchObject({
      code: 'SESSION_NOT_FOUND',
      httpStatus: 404,
    });
  });

  it('never asks Bilt about a stub-mode checkout or one without a session id', async () => {
    const bilt = biltRoutes({});
    const adapter = getBiltAdapter(stagingValues());
    expect(await adapter.getCheckoutStatus({ checkout: stagingCheckout({ mode: 'stub', stubOutcome: 'paid' }) })).toBe('pending');
    expect(await adapter.getCheckoutStatus({ checkout: stagingCheckout({ providerRef: undefined }) })).toBe('pending');
    expect(await adapter.getCheckoutStatus({ checkout: stagingCheckout({ providerRef: '../other' }) })).toBe('pending');
    expect(await adapter.getCheckoutStatus({ checkout: stagingCheckout(), stubStatus: 'paid', providerRef: 'not-a-uuid' })).toBe('pending');
    expect(bilt.calls).toHaveLength(0);
  });

  const recorded = (patch: Partial<BiltRecordedOutcome> = {}): BiltRecordedOutcome => ({
    status: 'COMPLETED',
    checkoutPaymentIdPresent: true,
    receivedAt: '2026-12-13T05:01:00.000Z',
    eventType: 'checkout.session.completed',
    orderId: ORDER_ID,
    ...patch,
  });

  it('uses a recorded webhook outcome first, without calling Bilt', async () => {
    const bilt = biltRoutes({});
    const adapter = getBiltAdapter(stagingValues());
    expect(await adapter.getCheckoutStatus({ checkout: stagingCheckout(), recordedOutcome: recorded() })).toBe('paid');
    expect(await adapter.getCheckoutStatus({ checkout: stagingCheckout(), recordedOutcome: recorded({ status: 'CANCELLED', checkoutPaymentIdPresent: false }) })).toBe('cancelled');
    expect(await adapter.getCheckoutStatus({ checkout: stagingCheckout(), recordedOutcome: recorded({ status: 'EXPIRED', checkoutPaymentIdPresent: false }) })).toBe('cancelled');
    expect(await adapter.getCheckoutStatus({ checkout: stagingCheckout(), recordedOutcome: recorded({ status: 'FAILED', checkoutPaymentIdPresent: false }) })).toBe('failed');
    expect(await adapter.getCheckoutStatus({ checkout: stagingCheckout(), recordedOutcome: recorded({ status: 'REVERSED' }) })).toBe('failed');
    expect(bilt.calls).toHaveLength(0);
  });

  it('falls back to the session read when the record is not final or not for this checkout', async () => {
    const bilt = biltRoutes({ read: () => jsonRes(sessionBody({ status: 'OPEN' })) });
    const adapter = getBiltAdapter(stagingValues());
    // COMPLETED without a payment id is not proof of payment.
    expect(await adapter.getCheckoutStatus({ checkout: stagingCheckout(), recordedOutcome: recorded({ checkoutPaymentIdPresent: false }) })).toBe('pending');
    // A record for another order is ignored.
    expect(await adapter.getCheckoutStatus({ checkout: stagingCheckout(), recordedOutcome: recorded({ orderId: 'another-order' }) })).toBe('pending');
    // The bare checkout id is not our order id: the order id carries our prefix.
    expect(await adapter.getCheckoutStatus({ checkout: stagingCheckout(), recordedOutcome: recorded({ orderId: CHECKOUT_ID }) })).toBe('pending');
    expect(await adapter.getCheckoutStatus({ checkout: stagingCheckout(), recordedOutcome: recorded({ orderId: undefined }) })).toBe('pending');
    expect(await adapter.getCheckoutStatus({ checkout: stagingCheckout(), recordedOutcome: null })).toBe('pending');
    expect(bilt.apiCalls()).toHaveLength(5);
  });
});
