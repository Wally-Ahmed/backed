// Shared test harness for the Bilt suites. No network: the global fetch and the
// Bilt-layer fetch both throw unless a test installs a mock. The staging URLs
// are the public ones printed in the Checkout spec (the only hosts that turn
// staging on); they are only ever handed to the mock. Client values are random
// per run; nothing here is a real secret.
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { afterEach, beforeEach, vi } from 'vitest';
import { setBiltFetchForTests, setBiltTimeoutForTests } from '../../netlify/functions/_lib/bilt/http';
import { resetBiltTokenCacheForTests } from '../../netlify/functions/_lib/bilt/staging';
import { createMemoryStore, setStoreForTests, withState } from '../../netlify/functions/_lib/store/index';
import type { Store } from '../../netlify/functions/_lib/store/index';
import type { DemoState } from '../../shared/types';

export type Handler = (req: Request) => Promise<Response>;

export const ORIGIN = 'http://localhost:5283';
export const SESSION = 'bilt-test-session-0001';
export const OTHER_SESSION = 'bilt-test-session-0002';
export const PANTRY = 'christopher-street-pantry';

export const TOKEN_URL = 'https://staging.biltrewards.com/realms/enterprise-partner/protocol/openid-connect/token';
export const API_BASE = 'https://staging.partnerapi.biltrewards.com';
export const CHECKOUT_HOST = 'https://staging.biltrewards.com';
export const SESSIONS_URL = `${API_BASE}/partner/checkout/v1/checkout-sessions`;

const BILT_VARS = [
  'BILT_MODE',
  'BILT_TOKEN_URL',
  'BILT_API_BASE_URL',
  'BILT_CHECKOUT_HOST',
  'BILT_CLIENT_ID',
  'BILT_CLIENT_SECRET',
  'BILT_WEBHOOK_PUBLIC_KEY',
  'BILT_REDIRECT_BASE_URL',
  'BILT_INTEGRATOR_CUSTOMER_ID',
  'BILT_MEMBER_SIGNIN',
  'BILT_MCP_DEBUG',
  'BILT_MCP_SCOPE',
  'BILT_MCP_RESOURCE',
  'BILT_MCP_MEMBER_TOOL',
];

export interface StagingValues {
  BILT_MODE: string;
  BILT_TOKEN_URL: string;
  BILT_API_BASE_URL: string;
  BILT_CHECKOUT_HOST: string;
  BILT_CLIENT_ID: string;
  BILT_CLIENT_SECRET: string;
  [name: string]: string;
}

/** A complete staging environment with random, obviously fake client values. */
export function stagingValues(extra: Record<string, string> = {}): StagingValues {
  return {
    BILT_MODE: 'staging',
    BILT_TOKEN_URL: TOKEN_URL,
    BILT_API_BASE_URL: API_BASE,
    BILT_CHECKOUT_HOST: CHECKOUT_HOST,
    BILT_CLIENT_ID: `test-client-${randomUUID()}`,
    BILT_CLIENT_SECRET: `test-secret-${randomUUID()}`,
    ...extra,
  };
}

/** Puts a staging environment into process.env for function-level tests. */
export function useStagingEnv(extra: Record<string, string> = {}): StagingValues {
  const values = stagingValues(extra);
  for (const [name, value] of Object.entries(values)) vi.stubEnv(name, value);
  return values;
}

export interface RecordingStore {
  store: Store;
  /** Every value ever written, in order. */
  writes: string[];
  dump(): Promise<string>;
}

export function recordingStore(): RecordingStore {
  const inner = createMemoryStore();
  const keys = new Set<string>();
  const writes: string[] = [];
  const store: Store = {
    get: (key) => inner.get(key),
    async set(key, value) {
      keys.add(key);
      writes.push(`${key}=${value}`);
      await inner.set(key, value);
    },
    async delete(key) {
      keys.delete(key);
      await inner.delete(key);
    },
  };
  return {
    store,
    writes,
    async dump() {
      const parts: string[] = [];
      for (const key of keys) parts.push(`${key}=${await inner.get(key)}`);
      return parts.join('\n');
    },
  };
}

export let currentStore: RecordingStore;

/** Call once per test file: isolates store, env, fetch, token cache and console. */
export function installIsolation(): void {
  beforeEach(() => {
    currentStore = recordingStore();
    setStoreForTests(currentStore.store);
    for (const name of BILT_VARS) vi.stubEnv(name, '');
    const noNetwork = () => {
      throw new Error('network access is not allowed in tests');
    };
    vi.stubGlobal('fetch', noNetwork);
    setBiltFetchForTests(noNetwork);
    resetBiltTokenCacheForTests();
  });
  afterEach(() => {
    setStoreForTests(null);
    setBiltFetchForTests(null);
    setBiltTimeoutForTests(null);
    resetBiltTokenCacheForTests();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
}

export interface BiltCall {
  url: string;
  init: RequestInit;
  headers: Headers;
  body: string;
}

export function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

/** Installs a mock for the Bilt-layer fetch and records every call. */
export function mockBilt(respond: (call: BiltCall) => Response | Promise<Response>): { calls: BiltCall[] } {
  const calls: BiltCall[] = [];
  setBiltFetchForTests(async (url, init) => {
    const call: BiltCall = { url, init, headers: new Headers(init.headers), body: typeof init.body === 'string' ? init.body : '' };
    calls.push(call);
    return respond(call);
  });
  return { calls };
}

export const TEST_SESSION_ID = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
export const TEST_PAYMENT_ID = '9b2f3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
/** A value shaped like a launch code (lc_ + 43 characters). Made up for the tests. */
export function fakeLaunchCode(): string {
  return `lc_${randomUUID().replace(/-/g, '')}TestLaunch_`; // 32 + 11 = 43
}
export function fakeToken(): string {
  return `test-token-${randomUUID()}`;
}

export interface CallOptions {
  method?: string;
  query?: string;
  body?: unknown;
  session?: string | null;
  headers?: Record<string, string>;
  rawBody?: string | Uint8Array;
  name?: string;
}

export async function call(
  handler: Handler,
  opts: CallOptions = {},
): Promise<{ status: number; body: any; text: string; headers: Headers }> {
  const headers = new Headers(opts.headers);
  const session = opts.session === undefined ? SESSION : opts.session;
  if (session !== null) headers.set('x-backed-demo-session', session);
  const init: RequestInit = { method: opts.method ?? 'GET', headers };
  if (opts.rawBody !== undefined) init.body = opts.rawBody as BodyInit;
  else if (opts.body !== undefined) {
    headers.set('content-type', 'application/json');
    init.body = JSON.stringify(opts.body);
  }
  const res = await handler(new Request(`${ORIGIN}/.netlify/functions/${opts.name ?? 'x'}${opts.query ?? ''}`, init));
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  return { status: res.status, body, text, headers: res.headers };
}

export function readState(session = SESSION): Promise<DemoState> {
  return withState(session, (state) => ({ state, result: structuredClone(state) }));
}

// ---- webhook signing with a keypair made at test time ------------------------

export interface WebhookKeys {
  /** `whpk_<base64 of the raw 32-byte public key>` */
  publicKey: string;
  /** The same key as `whpk_<base64 of the DER SubjectPublicKeyInfo>` */
  publicKeyDer: string;
  signHeader(webhookId: string, timestamp: number | string, rawBody: string): string;
}

export function makeWebhookKeys(): WebhookKeys {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const raw = Buffer.from((publicKey.export({ format: 'jwk' }) as { x: string }).x, 'base64url');
  const der = publicKey.export({ format: 'der', type: 'spki' });
  return {
    publicKey: `whpk_${raw.toString('base64')}`,
    publicKeyDer: `whpk_${Buffer.from(der).toString('base64')}`,
    signHeader(webhookId, timestamp, rawBody) {
      const signature = sign(null, Buffer.from(`${webhookId}.${timestamp}.${rawBody}`, 'utf8'), privateKey);
      return `v1a,${signature.toString('base64')}`;
    },
  };
}

export function webhookId(): string {
  return `msg_${randomUUID().replace(/-/g, '')}${randomUUID().replace(/-/g, '')}`;
}

/** A `checkout.session.*` body in the spec's shape, with made-up values. */
export function sessionEvent(opts: {
  type?: string;
  status?: string;
  sessionId?: string;
  orderId: string;
  paymentId?: string | null;
  timestamp?: string;
  allocation?: Record<string, unknown> | null;
}): string {
  const type = opts.type ?? 'checkout.session.completed';
  return JSON.stringify({
    type,
    timestamp: opts.timestamp ?? '2026-12-13T05:00:00.000Z',
    data: {
      sessionId: opts.sessionId ?? TEST_SESSION_ID,
      status: opts.status ?? 'COMPLETED',
      orderId: opts.orderId,
      configId: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d',
      merchantCatalogId: '2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e',
      checkoutPaymentId: opts.paymentId === undefined ? TEST_PAYMENT_ID : opts.paymentId,
      failure: null,
      integratorCustomerId: 'backed_customer_marker_should_not_be_stored',
      metadata: { note: 'metadata_marker_should_not_be_stored' },
      allocation:
        opts.allocation === undefined
          ? { amountCents: 1200, merchantSettledCents: null, biltCashCents: null, pointsAmount: null, credits: [{ creditId: 'credit_marker_should_not_be_stored', amountCents: 1 }] }
          : opts.allocation,
      refund: null,
    },
  });
}
