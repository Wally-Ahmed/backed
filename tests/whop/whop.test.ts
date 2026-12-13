// Backed Partners (Whop) gate: the pure decision, the server check with a
// mocked fetch, the function handler, and the upsell render (no DOM).
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import handler from '../../netlify/functions/whop-access';
import { checkWhopAccess, whopAccess, whopCheckoutUrl, whopConfig, WHOP_DEFAULT_API_BASE, WHOP_DEFAULT_PRODUCT_ID } from '../../netlify/functions/_lib/whop';
import { decideWhopGate, normalizeWhopUser, sponsorView } from '../../shared/whop';
import type { WhopAccessResponse } from '../../shared/whop';
import WhopUpsell, { upsellNote } from '../../src/components/WhopUpsell';

const KEY = 'test-key-not-real';
const ENV = { WHOP_API_KEY: KEY, WHOP_PRODUCT_ID: 'prod_abc123XYZ', WHOP_PLAN_ID: 'plan_def456' };
const CFG = { key: KEY, resourceId: 'prod_abc123XYZ', apiBase: WHOP_DEFAULT_API_BASE };

function fakeFetch(status: number, body: unknown) {
  return vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('decideWhopGate', () => {
  it('opens when no key is set', () => {
    expect(decideWhopGate({ kind: 'no_key' })).toEqual({ gate: 'open', source: 'off', reason: 'gate_off' });
  });
  it('opens on a Whop error (fail open)', () => {
    expect(decideWhopGate({ kind: 'error' })).toEqual({ gate: 'open', source: 'error', reason: 'whop_error' });
  });
  it('opens for a member, upsells otherwise', () => {
    expect(decideWhopGate({ kind: 'ok', hasAccess: true, accessLevel: 'customer' }).gate).toBe('open');
    expect(decideWhopGate({ kind: 'ok', hasAccess: false }).gate).toBe('upsell');
    expect(decideWhopGate({ kind: 'not_found' }).gate).toBe('upsell');
    expect(decideWhopGate({ kind: 'no_user' }).gate).toBe('upsell');
  });
  it('demo is labeled demo', () => {
    expect(decideWhopGate({ kind: 'demo', member: true })).toEqual({ gate: 'open', source: 'demo', reason: 'demo_member' });
    expect(decideWhopGate({ kind: 'demo', member: false })).toEqual({ gate: 'upsell', source: 'demo', reason: 'demo_none' });
  });
});

describe('sponsorView (client)', () => {
  const resp = (gate: 'open' | 'upsell'): WhopAccessResponse => ({ gate, source: 'whop', reason: gate === 'open' ? 'member' : 'no_user', checkoutUrl: null });
  it('holds briefly while loading, then shows the calculator; a failed call shows it', () => {
    expect(sponsorView({ status: 'loading' })).toBe('pending');
    expect(sponsorView({ status: 'loading', slow: true })).toBe('calculator');
    expect(sponsorView({ status: 'failed' })).toBe('calculator');
  });
  it('shows the upsell only on a clear upsell answer', () => {
    expect(sponsorView({ status: 'ready', response: resp('upsell') })).toBe('upsell');
    expect(sponsorView({ status: 'ready', response: resp('open') })).toBe('calculator');
  });
});

describe('normalizeWhopUser', () => {
  it('accepts usernames, @usernames and user_ ids', () => {
    expect(normalizeWhopUser('wally')).toBe('wally');
    expect(normalizeWhopUser(' @wally.ahmed ')).toBe('wally.ahmed');
    expect(normalizeWhopUser('user_AbC123')).toBe('user_AbC123');
  });
  it('rejects path tricks and junk', () => {
    for (const bad of ['', 'a', '../me', 'a/b', 'x?y', 'a b', '%2e%2e', 'x'.repeat(41), 42, null]) expect(normalizeWhopUser(bad)).toBeNull();
  });
});

describe('config', () => {
  it('is off without a key; the product falls back to Backed\'s real product', () => {
    expect(whopConfig({})).toBeNull();
    expect(whopConfig({ WHOP_PRODUCT_ID: 'prod_abc123XYZ' })).toBeNull();
    expect(whopConfig({ WHOP_API_KEY: KEY })?.resourceId).toBe('prod_2PCORG3flyaME');
    expect(whopConfig({ WHOP_API_KEY: KEY, WHOP_PRODUCT_ID: 'nope' })?.resourceId).toBe(WHOP_DEFAULT_PRODUCT_ID);
    expect(whopConfig(ENV)).toEqual(CFG);
  });
  it('ignores a non-Whop API base', () => {
    expect(whopConfig({ ...ENV, WHOP_API_BASE_URL: 'https://evil.example/api' })?.apiBase).toBe(WHOP_DEFAULT_API_BASE);
    expect(whopConfig({ ...ENV, WHOP_API_BASE_URL: 'http://api.whop.com/api/v1' })?.apiBase).toBe(WHOP_DEFAULT_API_BASE);
  });
  it('builds the checkout link from the plan id, or takes a Whop URL', () => {
    expect(whopCheckoutUrl({ WHOP_PLAN_ID: 'plan_def456' })).toBe('https://whop.com/checkout/plan_def456');
    expect(whopCheckoutUrl({ WHOP_CHECKOUT_URL: 'https://whop.com/backed/backed-partners/' })).toBe('https://whop.com/backed/backed-partners/');
    expect(whopCheckoutUrl({})).toBe('https://whop.com/checkout/plan_tD1dEZgxhF9bG');
    expect(whopCheckoutUrl({ WHOP_CHECKOUT_URL: 'https://evil.example/x' })).toBe('https://whop.com/checkout/plan_tD1dEZgxhF9bG');
    expect(whopCheckoutUrl({ WHOP_PLAN_ID: 'bad id' })).toBe('https://whop.com/checkout/plan_tD1dEZgxhF9bG');
  });
});

describe('checkWhopAccess (mocked fetch)', () => {
  it('calls the documented endpoint with the bearer key', async () => {
    const f = fakeFetch(200, { has_access: true, access_level: 'customer' });
    const out = await checkWhopAccess(CFG, 'user_AbC123', f as unknown as typeof fetch);
    expect(out).toEqual({ kind: 'ok', hasAccess: true, accessLevel: 'customer' });
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toBe('https://api.whop.com/api/v1/users/user_AbC123/access/prod_abc123XYZ');
    expect((init?.headers as Record<string, string>).authorization).toBe(`Bearer ${KEY}`);
    expect(init?.method).toBe('GET');
  });
  it('maps no access, 404, 5xx, 401, bad shape and network errors', async () => {
    expect(await checkWhopAccess(CFG, 'wally', fakeFetch(200, { has_access: false, access_level: 'no_access' }) as unknown as typeof fetch)).toEqual({
      kind: 'ok',
      hasAccess: false,
      accessLevel: 'no_access',
    });
    expect(await checkWhopAccess(CFG, 'wally', fakeFetch(404, { error: {} }) as unknown as typeof fetch)).toEqual({ kind: 'not_found' });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await checkWhopAccess(CFG, 'wally', fakeFetch(500, {}) as unknown as typeof fetch)).toEqual({ kind: 'error' });
    expect(await checkWhopAccess(CFG, 'wally', fakeFetch(401, {}) as unknown as typeof fetch)).toEqual({ kind: 'error' });
    expect(await checkWhopAccess(CFG, 'wally', fakeFetch(200, { nope: 1 }) as unknown as typeof fetch)).toEqual({ kind: 'error' });
    const boom = vi.fn(async () => {
      throw new TypeError('network');
    });
    expect(await checkWhopAccess(CFG, 'wally', boom as unknown as typeof fetch)).toEqual({ kind: 'error' });
  });
  it('times out and fails open', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const hang = vi.fn(
      (_u: unknown, init?: RequestInit) =>
        new Promise<Response>((_res, rej) => init?.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')))),
    );
    expect(await checkWhopAccess(CFG, 'wally', hang as unknown as typeof fetch, 20)).toEqual({ kind: 'error' });
  });
  it('never logs the key or the username', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await checkWhopAccess(CFG, 'secretuser', fakeFetch(503, { key: KEY }) as unknown as typeof fetch);
    const logged = warn.mock.calls.flat().join(' ');
    expect(logged).not.toContain(KEY);
    expect(logged).not.toContain('secretuser');
  });
});

describe('whopAccess', () => {
  it('no key: gate off, demo honored', async () => {
    const f = vi.fn();
    expect((await whopAccess({}, {}, f as unknown as typeof fetch)).body).toMatchObject({ gate: 'open', source: 'off' });
    expect((await whopAccess({}, { demo: 'none' }, f as unknown as typeof fetch)).body).toMatchObject({ gate: 'upsell', source: 'demo' });
    expect((await whopAccess({}, { demo: 'member' }, f as unknown as typeof fetch)).body).toMatchObject({ gate: 'open', source: 'demo' });
    expect((await whopAccess({}, { user: 'wally' }, f as unknown as typeof fetch)).body).toMatchObject({ gate: 'open', source: 'off' });
    expect(f).not.toHaveBeenCalled();
  });
  it('key set: demo is ignored, no user means upsell, no Whop call', async () => {
    const f = vi.fn();
    expect((await whopAccess(ENV, { demo: 'member' }, f as unknown as typeof fetch)).body).toMatchObject({ gate: 'upsell', source: 'whop', reason: 'no_user' });
    expect(f).not.toHaveBeenCalled();
  });
  it('key set: a bad username is a 400, a member opens, the checkout link comes back', async () => {
    const f = fakeFetch(200, { has_access: true, access_level: 'customer' });
    expect((await whopAccess(ENV, { user: '../x' }, f as unknown as typeof fetch)).status).toBe(400);
    const ok = await whopAccess(ENV, { user: 'wally' }, f as unknown as typeof fetch);
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ gate: 'open', source: 'whop', reason: 'member', checkoutUrl: 'https://whop.com/checkout/plan_def456', user: 'wally', accessLevel: 'customer' });
    expect(JSON.stringify(ok.body)).not.toContain(KEY);
  });
});

describe('whop-access handler', () => {
  it('GET with no env is gate off; POST is 405', async () => {
    vi.stubEnv('WHOP_API_KEY', '');
    vi.stubEnv('WHOP_PRODUCT_ID', '');
    const res = await handler(new Request('http://localhost/.netlify/functions/whop-access'));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ gate: 'open', source: 'off' });
    expect((await handler(new Request('http://localhost/.netlify/functions/whop-access', { method: 'POST' }))).status).toBe(405);
  });
  it('a Whop outage with a key set still opens', async () => {
    vi.stubEnv('WHOP_API_KEY', KEY);
    vi.stubEnv('WHOP_PRODUCT_ID', 'prod_abc123XYZ');
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('fetch', fakeFetch(502, {}));
    const res = await handler(new Request('http://localhost/.netlify/functions/whop-access?user=wally'));
    expect(await res.json()).toMatchObject({ gate: 'open', source: 'error' });
  });
  it('a non-member with a key set gets the upsell', async () => {
    vi.stubEnv('WHOP_API_KEY', KEY);
    vi.stubEnv('WHOP_PRODUCT_ID', 'prod_abc123XYZ');
    vi.stubGlobal('fetch', fakeFetch(200, { has_access: false, access_level: 'no_access' }));
    const res = await handler(new Request('http://localhost/.netlify/functions/whop-access?user=wally'));
    expect(await res.json()).toMatchObject({ gate: 'upsell', source: 'whop', reason: 'not_member' });
  });
});

describe('WhopUpsell render', () => {
  const noop = () => {};
  const base: WhopAccessResponse = { gate: 'upsell', source: 'whop', reason: 'no_user', checkoutUrl: 'https://whop.com/checkout/plan_def456' };
  const render = (response: WhopAccessResponse) =>
    renderToStaticMarkup(createElement(WhopUpsell, { response, userInput: '', onUserInput: noop, onCheck: noop, onSimulate: noop }));

  it('shows the plan, price and the Whop checkout link', () => {
    const html = render(base);
    expect(html).toContain('Backed Partners');
    expect(html).toContain('$29/mo');
    expect(html).toContain('href="https://whop.com/checkout/plan_def456"');
    expect(html).toContain('Check my membership');
    expect(html).not.toContain('Whop sandbox/demo');
  });
  it('labels the demo path and offers the simulated membership', () => {
    const html = render({ ...base, source: 'demo', reason: 'demo_none', checkoutUrl: null });
    expect(html).toContain('Whop sandbox/demo');
    expect(html).toContain('Simulate membership');
    expect(html).not.toContain('Check my membership');
    expect(html).toContain('checkout link is not set');
  });
  it('explains a failed membership check', () => {
    expect(upsellNote({ ...base, reason: 'not_member' })).toMatch(/no active Backed Partners membership/);
    expect(upsellNote({ ...base, reason: 'unknown_user' })).toMatch(/no user by that name/);
    expect(upsellNote(base)).toBeNull();
  });
});
