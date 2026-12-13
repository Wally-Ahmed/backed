import { describe, expect, it } from 'vitest';
import {
  biltConfigDetails,
  biltConfigProblems,
  biltInfo,
  biltWebhookEnabled,
  getBiltAdapter,
  STAGING_REQUIRED_VARS,
} from '../../netlify/functions/_lib/bilt/adapter';
import { BiltError } from '../../netlify/functions/_lib/bilt/errors';
import { createStubAdapter, stubEndpointEnabled } from '../../netlify/functions/_lib/bilt/stub';
import type { Checkout, Member } from '../../shared/types';
import { installIsolation, makeWebhookKeys, ORIGIN, stagingValues } from './harness';

installIsolation();

const STUB_LABEL = 'Bilt: demo stub, not connected to Bilt';
const STAGING_LABEL = 'Bilt Checkout staging, no real charge. Sign-in is a demo stub';
const DEMO_MEMBER: Member = { id: 'demo-member', mode: 'stub', fieldLabel: 'Points balance (demo)', fieldValue: '12,400 pts', pointsBalance: 12400 };

function checkout(patch: Partial<Checkout> = {}): Checkout {
  return {
    id: 'c0ffee00-0000-4000-8000-000000000001',
    campaignId: 'christopher-street-pantry',
    memberId: 'demo-member',
    amountCents: 1200,
    status: 'pending',
    credited: false,
    mode: 'stub',
    createdAt: '2026-12-13T05:00:00.000Z',
    ...patch,
  };
}

describe('adapter selection', () => {
  it('is the stub when nothing is configured', () => {
    const adapter = getBiltAdapter({});
    expect(adapter.mode).toBe('stub');
    expect(adapter.label).toBe(STUB_LABEL);
    expect(biltInfo({})).toEqual({ mode: 'stub', label: STUB_LABEL });
    expect(biltConfigProblems({})).toEqual([]);
  });

  it('is the stub by default from process.env', () => {
    expect(getBiltAdapter().mode).toBe('stub');
    expect(biltInfo()).toEqual({ mode: 'stub', label: STUB_LABEL });
  });

  it('is staging with just BILT_MODE=staging, a client id and a client secret: the three URLs default to the spec staging URLs', () => {
    const { BILT_MODE, BILT_CLIENT_ID, BILT_CLIENT_SECRET } = stagingValues();
    const env = { BILT_MODE, BILT_CLIENT_ID, BILT_CLIENT_SECRET };
    expect(STAGING_REQUIRED_VARS).toEqual(['BILT_CLIENT_ID', 'BILT_CLIENT_SECRET']);
    expect(biltConfigDetails(env)).toEqual([]);
    expect(getBiltAdapter(env).mode).toBe('staging');
    expect(biltInfo(env)).toEqual({ mode: 'staging', label: STAGING_LABEL });
    // Blank counts as unset.
    expect(getBiltAdapter({ ...env, BILT_TOKEN_URL: '', BILT_API_BASE_URL: '  ', BILT_CHECKOUT_HOST: '' }).mode).toBe('staging');
  });

  it('is staging only with BILT_MODE=staging and every variable set', () => {
    const env = stagingValues();
    const adapter = getBiltAdapter(env);
    expect(adapter.mode).toBe('staging');
    expect(adapter.label).toBe(STAGING_LABEL);
    expect(biltInfo(env)).toEqual({ mode: 'staging', label: STAGING_LABEL });
    expect(biltConfigProblems(env)).toEqual([]);
  });

  it('stays the stub when every variable is set but BILT_MODE is not staging', () => {
    for (const mode of [undefined, '', 'stub', 'production', 'STAGING', 'live']) {
      const env: Record<string, string | undefined> = { ...stagingValues(), BILT_MODE: mode };
      expect(getBiltAdapter(env).mode).toBe('stub');
      expect(biltConfigProblems(env)).toEqual([]);
    }
  });

  it.each(STAGING_REQUIRED_VARS.map((name) => [name]))('falls back to the stub and names %s when it is missing', (name) => {
    for (const blank of [undefined, '', '   ']) {
      const env: Record<string, string | undefined> = { ...stagingValues(), [name]: blank };
      const adapter = getBiltAdapter(env);
      expect(adapter.mode).toBe('stub');
      expect(adapter.label).toBe(STUB_LABEL);
      expect(biltInfo(env).mode).toBe('stub');
      expect(biltConfigProblems(env)).toEqual([name]);
    }
  });

  it('reports names only, never a value', () => {
    // BILT_TOKEN_URL is blank: not a problem, the spec's staging URL is used.
    const env: Record<string, string | undefined> = { ...stagingValues(), BILT_TOKEN_URL: '', BILT_CLIENT_ID: '', BILT_API_BASE_URL: 'http://plain.bilt.invalid' };
    const problems = biltConfigProblems(env);
    expect(problems.sort()).toEqual(['BILT_API_BASE_URL', 'BILT_CLIENT_ID']);
    const everything = JSON.stringify([problems, biltConfigDetails(env)]);
    for (const value of Object.values(env)) {
      if (value && value !== 'staging') expect(everything).not.toContain(value);
    }
    expect(biltConfigDetails(env)).toEqual(
      expect.arrayContaining([
        { name: 'BILT_CLIENT_ID', problem: 'missing' },
        { name: 'BILT_API_BASE_URL', problem: 'not_https_url' },
      ]),
    );
  });

  it('refuses the production hosts named in the spec (this build is staging only)', () => {
    const cases: Array<[string, string]> = [
      ['BILT_API_BASE_URL', 'https://partnerapi.biltrewards.com'],
      ['BILT_TOKEN_URL', 'https://www.bilt.com/realms/enterprise-partner/protocol/openid-connect/token'],
      ['BILT_CHECKOUT_HOST', 'https://www.bilt.com'],
    ];
    for (const [name, value] of cases) {
      const env = { ...stagingValues(), [name]: value };
      expect(getBiltAdapter(env).mode).toBe('stub');
      expect(biltConfigDetails(env)).toEqual([{ name, problem: 'production_host' }]);
    }
  });

  // The three staging URLs printed in the Checkout spec (docs/bilt/SPEC-NOTES.md section A).
  // Written out here on purpose, not taken from the harness: this is the allowlist under test.
  const SPEC_STAGING = {
    BILT_TOKEN_URL: 'https://staging.biltrewards.com/realms/enterprise-partner/protocol/openid-connect/token',
    BILT_API_BASE_URL: 'https://staging.partnerapi.biltrewards.com',
    BILT_CHECKOUT_HOST: 'https://staging.biltrewards.com',
  };
  const specEnv = (patch: Record<string, string> = {}) => ({ ...stagingValues(), ...SPEC_STAGING, ...patch });

  it('turns staging on for the three staging URLs in the spec', () => {
    const env = specEnv();
    expect(biltConfigDetails(env)).toEqual([]);
    expect(getBiltAdapter(env).mode).toBe('staging');
    expect(biltInfo(env)).toEqual({ mode: 'staging', label: STAGING_LABEL });
  });

  it('accepts the staging hosts in mixed case, with a trailing slash, or with the default port', () => {
    const variants: Array<Record<string, string>> = [
      { BILT_TOKEN_URL: 'HTTPS://Staging.BiltRewards.COM/realms/enterprise-partner/protocol/openid-connect/token' },
      { BILT_API_BASE_URL: 'https://STAGING.PartnerApi.biltrewards.com/' },
      { BILT_CHECKOUT_HOST: 'https://Staging.Biltrewards.Com' },
      { BILT_CHECKOUT_HOST: '  https://staging.biltrewards.com:443/  ' },
    ];
    for (const patch of variants) {
      const env = specEnv(patch);
      expect(biltConfigDetails(env)).toEqual([]);
      expect(getBiltAdapter(env).mode).toBe('staging');
    }
  });

  it.each([
    // trailing-dot hosts (the same machines to DNS, but not the hosts the spec prints)
    ['BILT_TOKEN_URL', 'https://staging.biltrewards.com./realms/enterprise-partner/protocol/openid-connect/token'],
    ['BILT_TOKEN_URL', 'https://www.bilt.com./realms/enterprise-partner/protocol/openid-connect/token'],
    ['BILT_API_BASE_URL', 'https://staging.partnerapi.biltrewards.com.'],
    ['BILT_API_BASE_URL', 'https://partnerapi.biltrewards.com.'],
    ['BILT_CHECKOUT_HOST', 'https://staging.biltrewards.com.'],
    // unrelated hosts, and look-alikes
    ['BILT_TOKEN_URL', 'https://example.com/realms/enterprise-partner/protocol/openid-connect/token'],
    ['BILT_API_BASE_URL', 'https://example.com'],
    ['BILT_CHECKOUT_HOST', 'https://example.com'],
    ['BILT_CHECKOUT_HOST', 'https://staging.biltrewards.com.evil.example'],
    ['BILT_API_BASE_URL', 'https://evil-staging.partnerapi.biltrewards.com'],
    ['BILT_CHECKOUT_HOST', 'https://biltrewards.com'],
    // a staging host, but the wrong one for this variable
    ['BILT_API_BASE_URL', 'https://staging.biltrewards.com'],
    ['BILT_TOKEN_URL', 'https://staging.partnerapi.biltrewards.com/realms/enterprise-partner/protocol/openid-connect/token'],
    ['BILT_CHECKOUT_HOST', 'https://staging.partnerapi.biltrewards.com'],
    ['BILT_API_BASE_URL', 'https://api.staging.biltrewards.com'],
    // a port
    ['BILT_TOKEN_URL', 'https://staging.biltrewards.com:8443/realms/enterprise-partner/protocol/openid-connect/token'],
    ['BILT_API_BASE_URL', 'https://staging.partnerapi.biltrewards.com:444'],
    ['BILT_CHECKOUT_HOST', 'https://staging.biltrewards.com:80'],
    // userinfo: the real host is what follows the @
    ['BILT_TOKEN_URL', 'https://staging.biltrewards.com@evil.example/realms/enterprise-partner/protocol/openid-connect/token'],
    ['BILT_API_BASE_URL', 'https://staging.partnerapi.biltrewards.com@evil.example'],
    ['BILT_CHECKOUT_HOST', 'https://staging.biltrewards.com@evil.example'],
    ['BILT_CHECKOUT_HOST', 'https://user:pass@staging.biltrewards.com'],
    // not https
    ['BILT_CHECKOUT_HOST', 'http://staging.biltrewards.com'],
    ['BILT_API_BASE_URL', 'staging.partnerapi.biltrewards.com'],
  ])('stays the stub and names %s for %s', (name, value) => {
    const env = specEnv({ [name]: value });
    const adapter = getBiltAdapter(env);
    expect(adapter.mode).toBe('stub');
    expect(adapter.label).toBe(STUB_LABEL); // never "no real charge" for a host that is not Bilt staging
    expect(biltInfo(env)).toEqual({ mode: 'stub', label: STUB_LABEL });
    expect(biltWebhookEnabled({ ...env, BILT_WEBHOOK_PUBLIC_KEY: makeWebhookKeys().publicKey })).toBe(false);
    expect(biltConfigProblems(env)).toEqual([name]);
    expect(JSON.stringify(biltConfigDetails(env))).not.toContain(value);
  });

  it('says why: not https, a production host, or not the staging host', () => {
    const why = (patch: Record<string, string>) => biltConfigDetails(specEnv(patch));
    expect(why({ BILT_CHECKOUT_HOST: 'https://example.com' })).toEqual([{ name: 'BILT_CHECKOUT_HOST', problem: 'not_staging_host' }]);
    expect(why({ BILT_CHECKOUT_HOST: 'https://staging.biltrewards.com.' })).toEqual([{ name: 'BILT_CHECKOUT_HOST', problem: 'not_staging_host' }]);
    expect(why({ BILT_CHECKOUT_HOST: 'https://staging.biltrewards.com:8443' })).toEqual([{ name: 'BILT_CHECKOUT_HOST', problem: 'not_staging_host' }]);
    expect(why({ BILT_CHECKOUT_HOST: 'https://www.bilt.com' })).toEqual([{ name: 'BILT_CHECKOUT_HOST', problem: 'production_host' }]);
    expect(why({ BILT_CHECKOUT_HOST: 'https://staging.biltrewards.com@evil.example' })).toEqual([{ name: 'BILT_CHECKOUT_HOST', problem: 'not_https_url' }]);
  });

  it('enables the webhook receiver only in staging with a verification key', () => {
    const key = makeWebhookKeys().publicKey;
    expect(biltWebhookEnabled({})).toBe(false);
    expect(biltWebhookEnabled({ BILT_WEBHOOK_PUBLIC_KEY: key })).toBe(false);
    expect(biltWebhookEnabled(stagingValues())).toBe(false);
    expect(biltWebhookEnabled(stagingValues({ BILT_WEBHOOK_PUBLIC_KEY: key }))).toBe(true);
    expect(biltWebhookEnabled({ ...stagingValues({ BILT_WEBHOOK_PUBLIC_KEY: key }), BILT_CLIENT_SECRET: '' })).toBe(false);
  });

  it('gates the bilt-stub endpoint: every action in stub mode, only signin in staging', () => {
    for (const action of [undefined, 'signin', 'complete-checkout', 'cancel-checkout', 'anything']) {
      expect(stubEndpointEnabled('stub', action)).toBe(true);
    }
    expect(stubEndpointEnabled('staging', 'signin')).toBe(true);
    for (const action of [undefined, null, '', 'complete-checkout', 'cancel-checkout', 'anything', 'SIGNIN', ' signin', ['signin'], { action: 'signin' }, true]) {
      expect(stubEndpointEnabled('staging', action)).toBe(false);
    }
    expect(stubEndpointEnabled('staging')).toBe(false);
  });
});

describe('stub adapter', () => {
  const adapter = createStubAdapter();

  it('sends sign-in to the demo page with the state encoded', async () => {
    const state = 'bilt-test-session-0001.0123456789abcdef0123456789abcdef';
    expect(await adapter.beginSignIn({ origin: ORIGIN, state })).toEqual({
      url: `${ORIGIN}/demo/bilt-signin?state=${encodeURIComponent(state)}`,
    });
    const odd = await adapter.beginSignIn({ origin: ORIGIN, state: 'a b&c=d' });
    expect(odd.url).toBe(`${ORIGIN}/demo/bilt-signin?state=a%20b%26c%3Dd`);
  });

  it('completes sign-in only for code=stub and returns the demo member', async () => {
    const done = await adapter.completeSignIn({ origin: ORIGIN, query: new URLSearchParams('code=stub&state=x') });
    expect(done.member).toEqual(DEMO_MEMBER);
    expect(done.serverOnly).toBeUndefined();
    for (const query of ['', 'code=', 'code=real', 'code=STUB', 'state=x']) {
      await expect(adapter.completeSignIn({ origin: ORIGIN, query: new URLSearchParams(query) })).rejects.toMatchObject({
        name: 'BiltError',
        code: 'BILT_SIGNIN_REJECTED',
      });
    }
  });

  it('creates a checkout as a redirect to the demo checkout page', async () => {
    const out = await adapter.createCheckout({
      origin: ORIGIN,
      checkoutId: 'c0ffee00-0000-4000-8000-000000000001',
      campaignId: 'christopher-street-pantry',
      itemName: '$12 holiday grocery bag',
      amountCents: 1200,
      returnUrl: `${ORIGIN}/campaign/christopher-street-pantry?checkout=c0ffee00-0000-4000-8000-000000000001`,
      member: DEMO_MEMBER,
    });
    expect(out.providerRef).toBeUndefined();
    expect(out.presentation.kind).toBe('redirect');
    const url = new URL((out.presentation as { url: string }).url);
    expect(url.origin + url.pathname).toBe(`${ORIGIN}/demo/bilt-checkout`);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      checkout: 'c0ffee00-0000-4000-8000-000000000001',
      item: '$12 holiday grocery bag',
      amountCents: '1200',
      return: '/campaign/christopher-street-pantry?checkout=c0ffee00-0000-4000-8000-000000000001',
    });
  });

  it('never puts another origin in the return path', async () => {
    const out = await adapter.createCheckout({
      origin: ORIGIN,
      checkoutId: 'c1',
      campaignId: 'x',
      itemName: 'Bag',
      amountCents: 1,
      returnUrl: 'https://elsewhere.invalid/campaign/x?checkout=c1',
      member: DEMO_MEMBER,
    });
    expect(new URL((out.presentation as { url: string }).url).searchParams.get('return')).toBe('/');
  });

  it('reports the recorded stub outcome, and only for stub-mode checkouts', async () => {
    expect(await adapter.getCheckoutStatus({ checkout: checkout() })).toBe('pending');
    expect(await adapter.getCheckoutStatus({ checkout: checkout({ stubOutcome: 'paid' }) })).toBe('paid');
    expect(await adapter.getCheckoutStatus({ checkout: checkout({ stubOutcome: 'cancelled' }) })).toBe('cancelled');
    // A claim passed alongside is ignored: only the stored outcome counts.
    expect(await adapter.getCheckoutStatus({ checkout: checkout(), stubStatus: 'paid' })).toBe('pending');
    expect(await adapter.getCheckoutStatus({ checkout: checkout({ mode: 'staging', stubOutcome: 'paid' }) })).toBe('pending');
  });
});

describe('staging adapter sign-in (not in the Bilt specs, so the demo stub)', () => {
  it('uses the stub flow and keeps the member in stub mode', async () => {
    const adapter = getBiltAdapter(stagingValues());
    const state = 'bilt-test-session-0001.0123456789abcdef0123456789abcdef';
    expect(await adapter.beginSignIn({ origin: ORIGIN, state })).toEqual({
      url: `${ORIGIN}/demo/bilt-signin?state=${encodeURIComponent(state)}`,
    });
    const done = await adapter.completeSignIn({ origin: ORIGIN, query: new URLSearchParams('code=stub') });
    expect(done.member).toEqual(DEMO_MEMBER);
    await expect(adapter.completeSignIn({ origin: ORIGIN, query: new URLSearchParams('code=other') })).rejects.toBeInstanceOf(BiltError);
  });

  it('mints an opaque customer id that fits the spec pattern and is not derived from the member', async () => {
    const adapter = getBiltAdapter(stagingValues());
    const a = await adapter.completeSignIn({ origin: ORIGIN, query: new URLSearchParams('code=stub') });
    const b = await adapter.completeSignIn({ origin: ORIGIN, query: new URLSearchParams('code=stub') });
    const idA = a.serverOnly?.integratorCustomerId as string;
    const idB = b.serverOnly?.integratorCustomerId as string;
    expect(idA).toMatch(/^[A-Za-z0-9_.:~-]{1,64}$/);
    expect(idA).toMatch(/^backed_[0-9a-f]{32}$/);
    expect(idA).not.toBe(idB);
    expect(idA).not.toContain('demo-member');
  });
});
