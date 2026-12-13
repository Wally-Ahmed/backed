import { describe, expect, it, vi } from 'vitest';
import {
  decodeWebhookPublicKey,
  parseSessionEvent,
  shouldReplaceOutcome,
  verifyBiltWebhook,
  webhookSeenKey,
  type BiltRecordedOutcome,
} from '../../netlify/functions/_lib/bilt/webhook';
import webhookHandler from '../../netlify/functions/bilt-webhook';
import {
  call,
  currentStore,
  installIsolation,
  makeWebhookKeys,
  mockBilt,
  sessionEvent,
  TEST_SESSION_ID,
  useStagingEnv,
  webhookId,
} from './harness';

installIsolation();

const NOW_MS = 1_800_000_000_000;
const NOW_S = NOW_MS / 1000;
const ORDER = 'c0ffee00-0000-4000-8000-000000000001';
const bytes = (text: string) => new TextEncoder().encode(text);

function headersFor(id: string, timestamp: number | string, signature: string): Headers {
  return new Headers({ 'webhook-id': id, 'webhook-timestamp': String(timestamp), 'webhook-signature': signature });
}

describe('webhook signature verification (Standard Webhooks, Ed25519)', () => {
  const keys = makeWebhookKeys();
  const env = { BILT_WEBHOOK_PUBLIC_KEY: keys.publicKey };
  const body = sessionEvent({ orderId: ORDER });
  const id = webhookId();

  it('accepts a good signature over "{id}.{timestamp}.{rawBody}"', () => {
    const out = verifyBiltWebhook({ env, nowMs: NOW_MS, rawBody: bytes(body), headers: headersFor(id, NOW_S, keys.signHeader(id, NOW_S, body)) });
    expect(out).toEqual({ ok: true, webhookId: id, timestampSeconds: NOW_S });
  });

  it('rejects a signature that does not match the body, the id or the timestamp', () => {
    const good = keys.signHeader(id, NOW_S, body);
    const tampered = body.replace('"COMPLETED"', '"CANCELLED"');
    expect(verifyBiltWebhook({ env, nowMs: NOW_MS, rawBody: bytes(tampered), headers: headersFor(id, NOW_S, good) })).toEqual({ ok: false, reason: 'bad_signature' });
    expect(verifyBiltWebhook({ env, nowMs: NOW_MS, rawBody: bytes(body), headers: headersFor(webhookId(), NOW_S, good) })).toEqual({ ok: false, reason: 'bad_signature' });
    expect(verifyBiltWebhook({ env, nowMs: NOW_MS, rawBody: bytes(body), headers: headersFor(id, NOW_S + 1, good) })).toEqual({ ok: false, reason: 'bad_signature' });
    // Re-serialised JSON is not the raw body.
    const reserialised = JSON.stringify(JSON.parse(body), null, 1);
    expect(verifyBiltWebhook({ env, nowMs: NOW_MS, rawBody: bytes(reserialised), headers: headersFor(id, NOW_S, good) })).toEqual({ ok: false, reason: 'bad_signature' });
  });

  it('rejects a signature made with another key, an unsigned delivery and other schemes', () => {
    const other = makeWebhookKeys();
    const raw = bytes(body);
    expect(verifyBiltWebhook({ env, nowMs: NOW_MS, rawBody: raw, headers: headersFor(id, NOW_S, other.signHeader(id, NOW_S, body)) })).toEqual({ ok: false, reason: 'bad_signature' });
    const bare = keys.signHeader(id, NOW_S, body).slice('v1a,'.length);
    expect(verifyBiltWebhook({ env, nowMs: NOW_MS, rawBody: raw, headers: headersFor(id, NOW_S, `v1,${bare}`) })).toEqual({ ok: false, reason: 'bad_signature' });
    expect(verifyBiltWebhook({ env, nowMs: NOW_MS, rawBody: raw, headers: headersFor(id, NOW_S, bare) })).toEqual({ ok: false, reason: 'bad_signature' });
    expect(verifyBiltWebhook({ env, nowMs: NOW_MS, rawBody: raw, headers: headersFor(id, NOW_S, 'v1a,') })).toEqual({ ok: false, reason: 'bad_signature' });
    expect(verifyBiltWebhook({ env, nowMs: NOW_MS, rawBody: raw, headers: new Headers() })).toEqual({ ok: false, reason: 'missing_headers' });
    expect(
      verifyBiltWebhook({ env, nowMs: NOW_MS, rawBody: raw, headers: new Headers({ 'webhook-id': id, 'webhook-timestamp': String(NOW_S) }) }),
    ).toEqual({ ok: false, reason: 'missing_headers' });
  });

  it('accepts the delivery if any one of several signatures verifies (key rotation)', () => {
    const other = makeWebhookKeys();
    const header = `${other.signHeader(id, NOW_S, body)} ${keys.signHeader(id, NOW_S, body)}`;
    expect(verifyBiltWebhook({ env, nowMs: NOW_MS, rawBody: bytes(body), headers: headersFor(id, NOW_S, header) }).ok).toBe(true);
  });

  it('rejects a timestamp more than 5 minutes from our clock, either way', () => {
    for (const [offset, ok] of [[-299, true], [299, true], [-301, false], [301, false], [-86_400, false]] as const) {
      const ts = NOW_S + offset;
      const out = verifyBiltWebhook({ env, nowMs: NOW_MS, rawBody: bytes(body), headers: headersFor(id, ts, keys.signHeader(id, ts, body)) });
      expect(out.ok).toBe(ok);
      if (!out.ok) expect(out.reason).toBe('stale');
    }
    const out = verifyBiltWebhook({ env, nowMs: NOW_MS, rawBody: bytes(body), headers: headersFor(id, 'soon', keys.signHeader(id, 'soon', body)) });
    expect(out).toEqual({ ok: false, reason: 'bad_timestamp' });
  });

  it('decodes whpk_ keys (raw 32 bytes, or DER) and refuses anything else', () => {
    expect(decodeWebhookPublicKey(keys.publicKey)).not.toBeNull();
    const derEnv = { BILT_WEBHOOK_PUBLIC_KEY: keys.publicKeyDer };
    expect(verifyBiltWebhook({ env: derEnv, nowMs: NOW_MS, rawBody: bytes(body), headers: headersFor(id, NOW_S, keys.signHeader(id, NOW_S, body)) }).ok).toBe(true);
    for (const bad of [undefined, '', 'whpk_', keys.publicKey.slice('whpk_'.length), 'whsec_abcd', 'whpk_AAAA', 'whpk_not base64!!']) {
      expect(decodeWebhookPublicKey(bad)).toBeNull();
      const out = verifyBiltWebhook({ env: { BILT_WEBHOOK_PUBLIC_KEY: bad }, nowMs: NOW_MS, rawBody: bytes(body), headers: headersFor(id, NOW_S, keys.signHeader(id, NOW_S, body)) });
      expect(out).toEqual({ ok: false, reason: 'key_invalid' });
    }
  });
});

describe('webhook event parsing', () => {
  const at = new Date('2026-12-13T05:01:00.000Z');

  it('keeps the outcome and drops everything personal or unneeded', () => {
    const parsed = parseSessionEvent(bytes(sessionEvent({ orderId: ORDER, allocation: { amountCents: 700, merchantSettledCents: null, biltCashCents: 100, pointsAmount: 400, credits: [] } })), at);
    expect(parsed).toEqual({
      sessionId: TEST_SESSION_ID,
      outcome: {
        status: 'COMPLETED',
        checkoutPaymentIdPresent: true,
        receivedAt: '2026-12-13T05:01:00.000Z',
        eventType: 'checkout.session.completed',
        eventTimestamp: '2026-12-13T05:00:00.000Z',
        orderId: ORDER,
        pointsAmount: 400,
        amountCents: 700,
      },
    });
  });

  it('records a cancelled session without a payment', () => {
    const parsed = parseSessionEvent(bytes(sessionEvent({ type: 'checkout.session.cancelled', status: 'CANCELLED', orderId: ORDER, paymentId: null, allocation: null })), at);
    expect(parsed?.outcome).toMatchObject({ status: 'CANCELLED', checkoutPaymentIdPresent: false, eventType: 'checkout.session.cancelled' });
    expect(parsed?.outcome).not.toHaveProperty('pointsAmount');
  });

  it('ignores other events and unusable bodies', () => {
    expect(parseSessionEvent(bytes('not json'), at)).toBeNull();
    expect(parseSessionEvent(bytes('[]'), at)).toBeNull();
    expect(parseSessionEvent(bytes(sessionEvent({ type: 'payment.captured', orderId: ORDER })), at)).toBeNull();
    expect(parseSessionEvent(bytes(sessionEvent({ sessionId: '../session/x', orderId: ORDER })), at)).toBeNull();
    expect(parseSessionEvent(bytes(sessionEvent({ status: 'paid; drop', orderId: ORDER })), at)).toBeNull();
  });

  it('never lets an older event replace a newer one', () => {
    const base: BiltRecordedOutcome = { status: 'REVERSED', checkoutPaymentIdPresent: true, receivedAt: 'x', eventType: 'checkout.session.refunded', eventTimestamp: '2026-12-13T06:00:00.000Z' };
    const older: BiltRecordedOutcome = { ...base, status: 'COMPLETED', eventType: 'checkout.session.completed', eventTimestamp: '2026-12-13T05:00:00.000Z' };
    const newer: BiltRecordedOutcome = { ...older, eventTimestamp: '2026-12-13T07:00:00.000Z' };
    expect(shouldReplaceOutcome(null, older)).toBe(true);
    expect(shouldReplaceOutcome(base, older)).toBe(false);
    expect(shouldReplaceOutcome(base, newer)).toBe(true);
  });
});

describe('bilt-webhook function', () => {
  function deliver(keys: ReturnType<typeof makeWebhookKeys>, body: string, opts: { id?: string; timestamp?: number; signature?: string; method?: string } = {}) {
    const id = opts.id ?? webhookId();
    const timestamp = opts.timestamp ?? Math.floor(Date.now() / 1000);
    return call(webhookHandler, {
      method: opts.method ?? 'POST',
      session: null,
      rawBody: body,
      headers: { 'webhook-id': id, 'webhook-timestamp': String(timestamp), 'webhook-signature': opts.signature ?? keys.signHeader(id, timestamp, body) },
    });
  }
  const storedOutcome = async () => {
    const raw = await currentStore.store.get(`bilt-session/${TEST_SESSION_ID}`);
    return raw === null ? null : (JSON.parse(raw) as BiltRecordedOutcome);
  };

  it('is 404 in stub mode, and in staging mode without a verification key', async () => {
    const keys = makeWebhookKeys();
    const body = sessionEvent({ orderId: ORDER });
    expect((await deliver(keys, body)).status).toBe(404);
    vi.stubEnv('BILT_WEBHOOK_PUBLIC_KEY', keys.publicKey); // key alone, stub mode
    expect((await deliver(keys, body)).status).toBe(404);
    useStagingEnv(); // staging, no key
    vi.stubEnv('BILT_WEBHOOK_PUBLIC_KEY', '');
    expect((await deliver(keys, body)).status).toBe(404);
    expect(currentStore.writes).toHaveLength(0);
  });

  it('stores the outcome of a correctly signed checkout.session.completed and answers 200', async () => {
    const keys = makeWebhookKeys();
    useStagingEnv({ BILT_WEBHOOK_PUBLIC_KEY: keys.publicKey });
    mockBilt(() => new Response('no call expected', { status: 599 }));
    const res = await deliver(keys, sessionEvent({ orderId: ORDER }));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(await storedOutcome()).toMatchObject({
      status: 'COMPLETED',
      checkoutPaymentIdPresent: true,
      eventType: 'checkout.session.completed',
      orderId: ORDER,
      pointsAmount: null,
      amountCents: 1200,
    });
    expect(typeof (await storedOutcome())?.receivedAt).toBe('string');
    // No personal data, no payment id, no metadata, no credits in anything written.
    const written = currentStore.writes.join('\n');
    for (const marker of ['customer_marker', 'metadata_marker', 'credit_marker', '9b2f3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d', 'integratorCustomerId']) {
      expect(written).not.toContain(marker);
    }
  });

  it('rejects a bad signature with 401 and stores nothing', async () => {
    const keys = makeWebhookKeys();
    const other = makeWebhookKeys();
    useStagingEnv({ BILT_WEBHOOK_PUBLIC_KEY: keys.publicKey });
    const body = sessionEvent({ orderId: ORDER });
    const id = webhookId();
    const ts = Math.floor(Date.now() / 1000);
    expect((await deliver(keys, body, { id, timestamp: ts, signature: other.signHeader(id, ts, body) })).status).toBe(401);
    expect((await deliver(keys, body.replace(ORDER, 'c0ffee00-0000-4000-8000-00000000beef'), { id, timestamp: ts, signature: keys.signHeader(id, ts, body) })).status).toBe(401);
    expect((await call(webhookHandler, { method: 'POST', session: null, rawBody: body })).status).toBe(401); // unsigned
    expect(currentStore.writes).toHaveLength(0);
  });

  it('rejects a stale timestamp with 401 even when the signature is valid', async () => {
    const keys = makeWebhookKeys();
    useStagingEnv({ BILT_WEBHOOK_PUBLIC_KEY: keys.publicKey });
    const res = await deliver(keys, sessionEvent({ orderId: ORDER }), { timestamp: Math.floor(Date.now() / 1000) - 301 });
    expect(res.status).toBe(401);
    expect(currentStore.writes).toHaveLength(0);
  });

  it('processes a webhook-id once: a replay is acknowledged and changes nothing', async () => {
    const keys = makeWebhookKeys();
    useStagingEnv({ BILT_WEBHOOK_PUBLIC_KEY: keys.publicKey });
    const id = webhookId();
    const first = await deliver(keys, sessionEvent({ orderId: ORDER }), { id });
    expect(first.body).toEqual({ ok: true });
    expect(await currentStore.store.get(webhookSeenKey(id))).not.toBeNull();
    const writesAfterFirst = currentStore.writes.length;

    // Same id, validly signed again, different content: must not be applied.
    const replay = await deliver(keys, sessionEvent({ type: 'checkout.session.cancelled', status: 'CANCELLED', orderId: ORDER, paymentId: null, allocation: null, timestamp: '2026-12-13T09:00:00.000Z' }), { id });
    expect(replay.status).toBe(200);
    expect(replay.body).toEqual({ ok: true, duplicate: true });
    expect(currentStore.writes).toHaveLength(writesAfterFirst);
    expect((await storedOutcome())?.status).toBe('COMPLETED');
  });

  it('keeps the newer event when deliveries arrive out of order', async () => {
    const keys = makeWebhookKeys();
    useStagingEnv({ BILT_WEBHOOK_PUBLIC_KEY: keys.publicKey });
    await deliver(keys, sessionEvent({ type: 'checkout.session.refunded', status: 'REVERSED', orderId: ORDER, timestamp: '2026-12-13T08:00:00.000Z', allocation: null }));
    await deliver(keys, sessionEvent({ orderId: ORDER, timestamp: '2026-12-13T05:00:00.000Z' }));
    expect((await storedOutcome())?.status).toBe('REVERSED');
  });

  it('acknowledges other event types without storing a session outcome, and refuses other methods', async () => {
    const keys = makeWebhookKeys();
    useStagingEnv({ BILT_WEBHOOK_PUBLIC_KEY: keys.publicKey });
    const res = await deliver(keys, JSON.stringify({ type: 'payment.captured', timestamp: '2026-12-13T05:00:00.000Z', data: {} }));
    expect(res.status).toBe(200);
    expect(await storedOutcome()).toBeNull();
    expect((await call(webhookHandler, { method: 'GET', session: null })).status).toBe(405);
  });

  it('answers 500 (so Bilt retries) when the configured key cannot be decoded', async () => {
    const keys = makeWebhookKeys();
    useStagingEnv({ BILT_WEBHOOK_PUBLIC_KEY: 'whpk_AAAA' });
    const res = await deliver(keys, sessionEvent({ orderId: ORDER }));
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('WEBHOOK_KEY_INVALID');
    expect(currentStore.writes).toHaveLength(0);
  });
});
