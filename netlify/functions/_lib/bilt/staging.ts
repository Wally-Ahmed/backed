// Bilt Checkout, STAGING, built only from Bilt's published Checkout spec
// (docs/bilt/specs/checkout-sdk.yml; every path, header and field below cites
// its line). What the spec does not define is not implemented.
//
// Run against real Bilt staging once (Sunday 12/13/2026, about 1:40 AM ET):
// the token, the session create and the session read behaved as written here.
// The hosted page and everything after it (payment, return, COMPLETED) is
// still ASSUMED: that page answered with a password wall. See README.md in
// this folder for what was verified.
//
// Secrets (client id, client secret, access token, launch code) are read at
// call time, kept in memory only, never logged and never put in an error.
import { randomBytes } from 'node:crypto';
import type { Checkout } from '../../../../shared/types';
import type { BiltAdapter } from './adapter';
import { biltConfigDetails, configuredCustomerId, isCustomerId, isSet, stagingUrl, type BiltEnv } from './config';
import { BiltError, LOCAL_CODES } from './errors';
import { biltRequest, errorFromEnvelope, isRecord, type BiltHttpResult } from './http';
import { stubBeginSignIn, stubCompleteSignIn } from './stub';
import { UUID_RE } from './util';
import type { BiltRecordedOutcome } from './webhook';

export const STAGING_LABEL = 'Bilt Checkout staging, no real charge. Sign-in is a demo stub';

// POST creates a session, GET /{sessionId} reads one (checkout-sdk.yml:618-622, :872-876).
const SESSIONS_PATH = '/partner/checkout/v1/checkout-sessions';
// orderId pattern (checkout-sdk.yml:2726-2730).
const ID_CHARS_RE = /^[A-Za-z0-9_.:~-]+$/;
// RedirectUrl pattern, verbatim (checkout-sdk.yml:2803).
const REDIRECT_URL_RE = /^(https:\/\/[^\s/?#:@]+|http:\/\/localhost)(:[0-9]{1,5})?([/?#]\S*)?$/;
// launchCode pattern, verbatim (checkout-sdk.yml:3087).
const LAUNCH_CODE_RE = /^lc_[A-Za-z0-9_-]{43}$/;

// The spec documents only `access_token` in the token response (:357) and a
// lifetime of "15 minutes [CHECK: confirm realm client setting]" (:163). The
// first staging run returned `expires_in: 900`, so that field is used when it
// is there; otherwise a short 5 minutes is assumed. Either way a 401 from the
// API re-mints once (:360-361).
const FALLBACK_TOKEN_LIFETIME_S = 300;
const TOKEN_REFRESH_SKEW_S = 30; // "refresh it shortly before expiry" (:165)

interface StagingConfig {
  tokenUrl: string;
  apiBase: string;
  checkoutHost: string;
  clientId: string;
  clientSecret: string;
}

function readConfig(env: BiltEnv): StagingConfig {
  const problems = biltConfigDetails({ ...env, BILT_MODE: 'staging' });
  if (problems.length > 0) {
    const names = [...new Set(problems.map((p) => p.name))].join(', ');
    throw new BiltError(LOCAL_CODES.notConfigured, `Bilt staging is not configured (${names}).`);
  }
  const get = (name: string) => (env[name] as string).trim();
  // The three URLs: the variable when set, else the spec's public staging URL.
  return {
    tokenUrl: stagingUrl(env, 'BILT_TOKEN_URL'),
    apiBase: stagingUrl(env, 'BILT_API_BASE_URL').replace(/\/+$/, ''),
    checkoutHost: stagingUrl(env, 'BILT_CHECKOUT_HOST').replace(/\/+$/, ''),
    clientId: get('BILT_CLIENT_ID'),
    clientSecret: get('BILT_CLIENT_SECRET'),
  };
}

// ---- access token (module memory only) -------------------------------------

interface CachedToken {
  token: string;
  expiresAtMs: number;
}
const tokenCache = new Map<string, CachedToken>();

/** Tests only. */
export function resetBiltTokenCacheForTests(): void {
  tokenCache.clear();
}

function cacheKey(cfg: StagingConfig): string {
  return `${cfg.tokenUrl}\n${cfg.clientId}`;
}

async function accessToken(cfg: StagingConfig): Promise<string> {
  const key = cacheKey(cfg);
  const cached = tokenCache.get(key);
  if (cached && cached.expiresAtMs > Date.now()) return cached.token;

  // Client-credentials grant exactly as the spec's example (checkout-sdk.yml:147-154):
  // POST, `Content-Type: application/x-www-form-urlencoded`, grant_type,
  // client_id, client_secret. No scope or audience is sent (:135-138).
  const form = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
  });
  const res = await biltRequest('token', cfg.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  // The token endpoint's error shape is not in the spec, so nothing is read from it.
  if (!res.ok) {
    throw new BiltError(LOCAL_CODES.tokenFailed, `Bilt token request failed (HTTP ${res.status}).`, { httpStatus: res.status });
  }
  const token = isRecord(res.body) ? res.body.access_token : undefined; // `.access_token` (:357)
  if (typeof token !== 'string' || token.length === 0) {
    throw new BiltError(LOCAL_CODES.badResponse, 'Bilt token response had no access token.', { httpStatus: res.status });
  }
  const expiresIn = isRecord(res.body) ? res.body.expires_in : undefined;
  const lifetimeS = typeof expiresIn === 'number' && Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : FALLBACK_TOKEN_LIFETIME_S;
  tokenCache.set(key, { token, expiresAtMs: Date.now() + Math.max(0, lifetimeS - TOKEN_REFRESH_SKEW_S) * 1000 });
  return token;
}

/**
 * One authorized partner-API call: `Authorization: Bearer <access_token>`
 * (checkout-sdk.yml:144-145). On 401 the cached token is dropped and the call
 * is repeated once with a fresh one (:360-361). Non-2xx throws a BiltError
 * built from the error envelope.
 */
async function authorized(
  what: string,
  cfg: StagingConfig,
  url: string,
  init: (token: string) => RequestInit,
): Promise<BiltHttpResult> {
  let res = await biltRequest(what, url, init(await accessToken(cfg)));
  if (res.status === 401) {
    tokenCache.delete(cacheKey(cfg));
    res = await biltRequest(what, url, init(await accessToken(cfg)));
  }
  if (!res.ok) throw errorFromEnvelope(what, res);
  return res;
}

// ---- status mapping ---------------------------------------------------------

/**
 * Session statuses (checkout-sdk.yml:3052-3060; webhook `data.status` :3478-3484):
 *   COMPLETED, and legacy CAPTURED ("reports to partners as COMPLETED"), mean
 *   paid ONLY when `checkoutPaymentId` is set ("After payment, `status` is
 *   `COMPLETED` and `checkoutPaymentId` is set", :466; "Absent while no payment
 *   exists yet", :3074-3077). Without it we keep waiting.
 *   CANCELLED / EXPIRED -> cancelled. FAILED / REVERSED (full refund) -> failed.
 *   OPEN -> pending. Anything unknown -> pending (never paid).
 *
 * MANUAL-capture caveat (checkout-sdk.yml:95-98): for a merchant configured for
 * MANUAL capture, "Current `checkout.session.completed` events are not proof
 * that a MANUAL payment settled: confirmation can leave it `AUTHORIZED`". The
 * payment webhooks that would tell authorization from settlement are "Planned —
 * not yet available", so this build cannot tell them apart either. Which
 * capture mode our merchant config uses is set by Bilt at onboarding.
 */
export function mapSessionStatus(status: unknown, checkoutPaymentIdPresent: boolean): Checkout['status'] {
  switch (status) {
    case 'COMPLETED':
    case 'CAPTURED':
      return checkoutPaymentIdPresent ? 'paid' : 'pending';
    case 'CANCELLED':
    case 'EXPIRED':
      return 'cancelled';
    case 'FAILED':
    case 'REVERSED':
      return 'failed';
    default:
      return 'pending';
  }
}

/** A webhook record is used only when it is for this checkout and already final. */
function statusFromRecorded(checkout: Checkout, recorded: BiltRecordedOutcome | null | undefined): Checkout['status'] | null {
  if (!recorded) return null;
  // `data.orderId` is our own order id echoed back (checkout-sdk.yml:3485-3488).
  if (recorded.orderId !== orderIdFor(checkout.id)) return null;
  const status = mapSessionStatus(recorded.status, recorded.checkoutPaymentIdPresent === true);
  return status === 'pending' ? null : status;
}

// ---- adapter ----------------------------------------------------------------

/**
 * The `orderId` we send for a checkout (checkout-sdk.yml:2726-2734; 1-255 of
 * [A-Za-z0-9_.:~-]). The staging credentials are shared by every hackathon
 * team, so our ids carry our own prefix; Bilt "only stores and echoes it".
 */
export function orderIdFor(checkoutId: string): string {
  return `backed-${checkoutId}`;
}

/** Where the demo session's guest customer id lives under `state.auth.serverOnly`. */
export const CHECKOUT_CUSTOMER_KEY = 'checkoutCustomerId';

/**
 * Guest checkout does not depend on sign-in: the first staging checkout of a
 * demo session mints one opaque customer id, `backed_guest_<32 random hex>`
 * (fits `integratorCustomerId`, checkout-sdk.yml:2716-2724; derived from
 * nothing personal), and later checkouts reuse it. Returns `serverOnly` with
 * the id in place, every other key kept. Nothing is minted when
 * BILT_INTEGRATOR_CUSTOMER_ID is set: that value is sent instead.
 */
export function ensureCheckoutCustomerId(
  serverOnly: Record<string, unknown> | undefined,
  env: BiltEnv = process.env,
): { serverOnly: Record<string, unknown> | undefined; minted: boolean } {
  if (configuredCustomerId(env) !== null || isCustomerId(serverOnly?.[CHECKOUT_CUSTOMER_KEY])) return { serverOnly, minted: false };
  return { serverOnly: { ...serverOnly, [CHECKOUT_CUSTOMER_KEY]: `backed_guest_${randomBytes(16).toString('hex')}` }, minted: true };
}

function customerIdFor(env: BiltEnv, serverOnly: Record<string, unknown> | undefined): string {
  // A customer id Bilt already knows, when one is configured (validated by readConfig).
  const configured = configuredCustomerId(env);
  if (configured !== null) return configured;
  const value = serverOnly?.[CHECKOUT_CUSTOMER_KEY];
  // 1-64 characters of [A-Za-z0-9_.:~-] (checkout-sdk.yml:2716-2720).
  if (isCustomerId(value)) return value;
  throw new BiltError(LOCAL_CODES.invalidCheckout, 'The checkout has no usable customer id.');
}

/**
 * `redirectOverrides` URL (checkout-sdk.yml:2772-2806): our return page on
 * BILT_REDIRECT_BASE_URL, or on the request origin when that is not set. Each
 * URL must be https, or http://localhost with any port (:408-409, pattern
 * :2803), at most 2048 characters. When ours does not match (for example
 * http://127.0.0.1) the overrides are left out and Bilt uses the default pages
 * it has on file (:405-407).
 */
function redirectUrlFor(env: BiltEnv, origin: string, returnUrl: string): string | null {
  try {
    const base = new URL(isSet(env.BILT_REDIRECT_BASE_URL) ? env.BILT_REDIRECT_BASE_URL.trim() : origin);
    const target = new URL(returnUrl);
    const url = base.origin + target.pathname + target.search;
    return url.length <= 2048 && REDIRECT_URL_RE.test(url) ? url : null;
  } catch {
    return null;
  }
}

export function createStagingAdapter(env: BiltEnv = process.env): BiltAdapter {
  return {
    mode: 'staging',
    label: STAGING_LABEL,

    // Member sign-in is not in the specs: the same demo-stub flow as stub mode.
    beginSignIn: stubBeginSignIn,

    async completeSignIn(ctx) {
      const { member } = await stubCompleteSignIn(ctx);
      // Our own opaque customer key for Bilt's `integratorCustomerId`
      // (checkout-sdk.yml:2716-2724): random, stable for this connection, and
      // derived from nothing personal. Server only.
      return { member, serverOnly: { integratorCustomerId: `backed_${randomBytes(16).toString('hex')}` } };
    },

    async createCheckout(ctx) {
      const cfg = readConfig(env);
      const integratorCustomerId = customerIdFor(env, ctx.serverOnly);
      const orderId = orderIdFor(ctx.checkoutId); // 1-255 of [A-Za-z0-9_.:~-] (checkout-sdk.yml:2726-2730)
      if (orderId.length < 1 || orderId.length > 255 || !ID_CHARS_RE.test(orderId)) {
        throw new BiltError(LOCAL_CODES.invalidCheckout, 'The checkout id is not usable as a Bilt order id.');
      }
      if (!Number.isSafeInteger(ctx.amountCents) || ctx.amountCents <= 0) {
        throw new BiltError(LOCAL_CODES.invalidCheckout, 'The checkout amount must be a positive whole number of cents.');
      }
      const title = ctx.itemName.trim().slice(0, 100); // 1-100 (checkout-sdk.yml:2936-2947)
      if (title.length === 0) throw new BiltError(LOCAL_CODES.invalidCheckout, 'The checkout item needs a name.');
      // 1-255 characters, unique within the request (checkout-sdk.yml:2928-2935).
      const integratorSkuId = `backed-bag-${ctx.campaignId.replace(/[^A-Za-z0-9_.:~-]/g, '-')}`.slice(0, 255);

      // CreatePaymentRequest (checkout-sdk.yml:2705-2751) is `additionalProperties:
      // false`: exactly these fields. One USD PRODUCT line; `amountCents` must
      // equal `quantity x unitPriceCents` (:2917-2979). `title` is sent because
      // it is required for a `self-contained` setup (:2942-2944).
      const body: Record<string, unknown> = {
        integratorCustomerId,
        orderId,
        lineItems: [
          {
            integratorSkuId,
            title,
            lineItemType: 'PRODUCT',
            quantity: 1,
            unitPriceCents: ctx.amountCents,
            amountCents: ctx.amountCents,
            currency: 'USD',
          },
        ],
      };
      const redirect = redirectUrlFor(env, ctx.origin, ctx.returnUrl);
      // paymentSuccess / sessionExpired / sessionCancel (checkout-sdk.yml:2783-2795),
      // all to the same return page, which asks the server what happened. Bilt adds
      // `sessionId` (and its own `orderId`) to the query (:499-501).
      if (redirect) body.redirectOverrides = { paymentSuccess: redirect, sessionExpired: redirect, sessionCancel: redirect };

      const res = await authorized('create checkout session', cfg, `${cfg.apiBase}${SESSIONS_PATH}`, (token) => ({
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`, // checkout-sdk.yml:144-145, :370
          // Required, any string up to 255 characters (checkout-sdk.yml:2104-2117, :371).
          // Derived from our checkout id, so a retry replays the same session (:176-181).
          // Prefixed like the order id: the key namespace is shared with other teams.
          'Idempotency-Key': `backed-checkout-${ctx.checkoutId}`,
          'Content-Type': 'application/json', // checkout-sdk.yml:372
        },
        body: JSON.stringify(body),
      }));

      // 200 `{ data: CheckoutSession }` (checkout-sdk.yml:665-682, :3028-3107).
      const data = isRecord(res.body) && isRecord(res.body.data) ? res.body.data : null;
      const sessionId = data && typeof data.sessionId === 'string' ? data.sessionId : '';
      if (!UUID_RE.test(sessionId)) {
        throw new BiltError(LOCAL_CODES.badResponse, 'Bilt returned no usable session id.', { httpStatus: res.status });
      }
      if (data && typeof data.orderId === 'string' && data.orderId !== orderId) {
        throw new BiltError(LOCAL_CODES.sessionMismatch, 'Bilt returned a session for a different order.', { httpStatus: res.status });
      }
      // The launch code is absent on a replay once a launch was consumed or
      // the session closed (checkout-sdk.yml:631-636, :3095-3096).
      const launchCode = data && typeof data.launchCode === 'string' ? data.launchCode : '';
      if (!LAUNCH_CODE_RE.test(launchCode)) {
        throw new BiltError(LOCAL_CODES.launchUnavailable, 'Bilt returned no launch code for this session. Start a new checkout.', {
          httpStatus: res.status,
        });
      }
      // `{checkout-host}/checkout/{sessionId}#launchCode={launchCode}`
      // (checkout-sdk.yml:346, :949-953). The launch code lives ONLY in this
      // fragment: it is not stored, not logged, and never in a query string.
      return {
        presentation: { kind: 'redirect', url: `${cfg.checkoutHost}/checkout/${sessionId}#launchCode=${launchCode}` },
        providerRef: sessionId,
      };
    },

    async getCheckoutStatus(ctx) {
      const checkout = ctx.checkout;
      const providerRef = ctx.providerRef ?? checkout.providerRef;
      // A checkout made in stub mode, or without a Bilt session, is never asked about.
      if (checkout.mode !== 'staging' || typeof providerRef !== 'string' || !UUID_RE.test(providerRef)) return 'pending';

      // 1. A verified webhook is the source of truth (checkout-sdk.yml:467-468).
      const recorded = statusFromRecorded(checkout, ctx.recordedOutcome);
      if (recorded) return recorded;

      // 2. Fallback: the session read, GET .../checkout-sessions/{sessionId}
      //    (checkout-sdk.yml:872-892; request shape :461-464).
      const cfg = readConfig(env);
      const res = await authorized('read checkout session', cfg, `${cfg.apiBase}${SESSIONS_PATH}/${providerRef}`, (token) => ({
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      }));
      const data = isRecord(res.body) && isRecord(res.body.data) ? res.body.data : null;
      if (!data) throw new BiltError(LOCAL_CODES.badResponse, 'Bilt returned no session.', { httpStatus: res.status });
      // `orderId` is "Your `orderId` sent at create, echoed unchanged" (:3061-3064).
      if (data.orderId !== orderIdFor(checkout.id)) {
        throw new BiltError(LOCAL_CODES.sessionMismatch, 'Bilt returned a session for a different order.', { httpStatus: res.status });
      }
      const paymentIdPresent = typeof data.checkoutPaymentId === 'string' && data.checkoutPaymentId.length > 0; // :3071-3078
      const status = mapSessionStatus(data.status, paymentIdPresent);
      if (status === 'paid') {
        // `amounts.subtotalCents` = "Sum of `amountCents` over all line items" (:3201-3216).
        const amounts = isRecord(data.amounts) ? data.amounts : null;
        if (!amounts || amounts.subtotalCents !== checkout.amountCents || amounts.currency !== 'USD') {
          throw new BiltError(LOCAL_CODES.sessionMismatch, 'Bilt reported a different amount for this session.', { httpStatus: res.status });
        }
      }
      return status;
    },
  };
}
