// Verification and parsing of Bilt's `checkout.session.*` webhooks, from the
// Checkout spec only (docs/bilt/specs/checkout-sdk.yml). Pure functions plus
// one env read (the public verification key). No store access here.
//
// NOT exercised against real Bilt: everything is ASSUMED until the first
// staging delivery (see README.md in this folder).
import { createHash, createPublicKey, verify as cryptoVerify, type KeyObject } from 'node:crypto';
import { UUID_RE } from './util';

type Env = Record<string, string | undefined>;

/** What we keep per Bilt session after a verified webhook. No personal data. */
export interface BiltRecordedOutcome {
  /** `data.status` (checkout-sdk.yml:3478-3484). */
  status: string;
  /** Whether `data.checkoutPaymentId` carried a value (checkout-sdk.yml:3499-3506). The id itself is not kept. */
  checkoutPaymentIdPresent: boolean;
  /** When we received it (ISO). */
  receivedAt: string;
  /** Event `type` (checkout-sdk.yml:276-282). */
  eventType: string;
  /** Event `timestamp`: when it occurred (checkout-sdk.yml:3448-3452). Used for ordering (:305). */
  eventTimestamp?: string;
  /** `data.orderId`: OUR order id, echoed (checkout-sdk.yml:3485-3488). Binds the record to our checkout. */
  orderId?: string;
  /** `data.allocation.pointsAmount` (checkout-sdk.yml:3688-3691). */
  pointsAmount?: number | null;
  /** `data.allocation.amountCents`, the card leg (checkout-sdk.yml:3664-3671). */
  amountCents?: number | null;
}

/** Replay window: "more than 5 minutes from your clock" (checkout-sdk.yml:262-263, :2234-2236). */
export const WEBHOOK_TOLERANCE_SECONDS = 300;
export const WEBHOOK_MAX_BODY_BYTES = 256 * 1024;

const KEY_PREFIX = 'whpk_'; // checkout-sdk.yml:259-261
const SIG_PREFIX = 'v1a,'; // checkout-sdk.yml:252, :2247-2251
// DER header of an Ed25519 SubjectPublicKeyInfo (RFC 8410); the 32 key bytes follow.
const SPKI_ED25519_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

export function webhookKeyConfigured(env: Env = process.env): boolean {
  const value = env.BILT_WEBHOOK_PUBLIC_KEY;
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Decodes `whpk_<base64>`: "the key bytes are the base64-decoded value after
 * the prefix" (checkout-sdk.yml:259-261). ASSUMED: those bytes are the raw
 * 32-byte Ed25519 public key (the Standard Webhooks form). A 44-byte DER
 * SubjectPublicKeyInfo is also accepted in case Bilt issues that encoding.
 * Returns null for anything else.
 */
export function decodeWebhookPublicKey(value: string | undefined): KeyObject | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith(KEY_PREFIX)) return null;
  const b64 = trimmed.slice(KEY_PREFIX.length);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return null;
  const bytes = Buffer.from(b64, 'base64');
  let raw: Buffer;
  if (bytes.length === 32) raw = bytes;
  else if (bytes.length === 44 && bytes.subarray(0, 12).equals(SPKI_ED25519_PREFIX)) raw = bytes.subarray(12);
  else return null;
  try {
    return createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: raw.toString('base64url') }, format: 'jwk' });
  } catch {
    return null;
  }
}

export type WebhookVerification =
  | { ok: true; webhookId: string; timestampSeconds: number }
  | { ok: false; reason: 'key_invalid' | 'missing_headers' | 'bad_timestamp' | 'stale' | 'bad_signature' };

/**
 * Standard Webhooks verification with Ed25519, as the spec lists it
 * (checkout-sdk.yml:246-265):
 *   headers `webhook-id`, `webhook-timestamp` (Unix seconds), `webhook-signature`
 *   (space-separated `v1a,<base64>`; accept if ANY verifies);
 *   signed content = "{webhook-id}.{webhook-timestamp}.{rawBody}" over the RAW bytes;
 *   reject when the timestamp is more than 5 minutes from our clock.
 * Deduplication on `webhook-id` (step 5) is the caller's job, after this passes.
 */
export function verifyBiltWebhook(input: {
  headers: Headers;
  rawBody: Uint8Array;
  nowMs?: number;
  env?: Env;
}): WebhookVerification {
  const env = input.env ?? process.env;
  const key = decodeWebhookPublicKey(env.BILT_WEBHOOK_PUBLIC_KEY);
  if (!key) return { ok: false, reason: 'key_invalid' };

  const webhookId = input.headers.get('webhook-id') ?? '';
  const timestamp = input.headers.get('webhook-timestamp') ?? '';
  const signatureHeader = input.headers.get('webhook-signature') ?? '';
  if (!webhookId || !timestamp || !signatureHeader) return { ok: false, reason: 'missing_headers' };
  // The spec's form is `msg_<64-hex>` (:250). We only require a sane token here
  // (the signature covers the id, and the store key is a hash of it).
  if (webhookId.length > 255 || /\s/.test(webhookId)) return { ok: false, reason: 'missing_headers' };

  if (!/^[0-9]{1,12}$/.test(timestamp)) return { ok: false, reason: 'bad_timestamp' };
  const timestampSeconds = Number(timestamp);
  const nowSeconds = Math.floor((input.nowMs ?? Date.now()) / 1000);
  if (Math.abs(nowSeconds - timestampSeconds) > WEBHOOK_TOLERANCE_SECONDS) return { ok: false, reason: 'stale' };

  const signed = Buffer.concat([Buffer.from(`${webhookId}.${timestamp}.`, 'utf8'), Buffer.from(input.rawBody)]);
  const candidates = signatureHeader.split(' ').filter((part) => part.length > 0).slice(0, 8);
  for (const candidate of candidates) {
    if (!candidate.startsWith(SIG_PREFIX)) continue;
    const b64 = candidate.slice(SIG_PREFIX.length);
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) continue;
    const signature = Buffer.from(b64, 'base64');
    if (signature.length !== 64) continue;
    try {
      if (cryptoVerify(null, signed, key, signature)) return { ok: true, webhookId, timestampSeconds };
    } catch {
      // try the next signature
    }
  }
  return { ok: false, reason: 'bad_signature' };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function intOrNull(value: unknown): number | null | undefined {
  if (value === null) return null;
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return value;
  return undefined;
}

/**
 * Reads a verified body. Returns the Bilt `sessionId` and the outcome to
 * record for `checkout.session.*` events (checkout-sdk.yml:276-282, data
 * fields :3454-3526); null for any other event or an unusable body. Only the
 * fields listed on BiltRecordedOutcome are kept: no customer id, no metadata,
 * no payment id, no credits.
 */
export function parseSessionEvent(rawBody: Uint8Array, receivedAt: Date): { sessionId: string; outcome: BiltRecordedOutcome } | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(rawBody).toString('utf8'));
  } catch {
    return null;
  }
  if (!isRecord(parsed) || typeof parsed.type !== 'string' || !isRecord(parsed.data)) return null;
  if (!/^checkout\.session\.[a-z_]{1,32}$/.test(parsed.type)) return null;
  const data = parsed.data;
  if (typeof data.sessionId !== 'string' || !UUID_RE.test(data.sessionId)) return null;
  if (typeof data.status !== 'string' || !/^[A-Z_]{1,32}$/.test(data.status)) return null;

  const outcome: BiltRecordedOutcome = {
    status: data.status,
    checkoutPaymentIdPresent: typeof data.checkoutPaymentId === 'string' && data.checkoutPaymentId.length > 0,
    receivedAt: receivedAt.toISOString(),
    eventType: parsed.type,
  };
  if (typeof parsed.timestamp === 'string' && parsed.timestamp.length <= 40 && !Number.isNaN(Date.parse(parsed.timestamp))) {
    outcome.eventTimestamp = new Date(Date.parse(parsed.timestamp)).toISOString();
  }
  // Same pattern the spec gives our orderId on the way in (checkout-sdk.yml:2726-2730).
  if (typeof data.orderId === 'string' && /^[A-Za-z0-9_.:~-]{1,255}$/.test(data.orderId)) outcome.orderId = data.orderId;
  if (isRecord(data.allocation)) {
    const points = intOrNull(data.allocation.pointsAmount);
    const cents = intOrNull(data.allocation.amountCents);
    if (points !== undefined) outcome.pointsAmount = points;
    if (cents !== undefined) outcome.amountCents = cents;
  }
  return { sessionId: data.sessionId.toLowerCase(), outcome };
}

/**
 * Delivery is unordered: "Order on the payload `timestamp`"
 * (checkout-sdk.yml:305-308). An older event never replaces a newer one.
 */
export function shouldReplaceOutcome(existing: BiltRecordedOutcome | null, incoming: BiltRecordedOutcome): boolean {
  if (!existing) return true;
  if (!existing.eventTimestamp || !incoming.eventTimestamp) return true;
  return Date.parse(incoming.eventTimestamp) >= Date.parse(existing.eventTimestamp);
}

/** Parses what `bilt-webhook` stored; null when missing or malformed. */
export function readRecordedOutcome(stored: string | null): BiltRecordedOutcome | null {
  if (!stored) return null;
  try {
    const value: unknown = JSON.parse(stored);
    if (!isRecord(value) || typeof value.status !== 'string' || typeof value.checkoutPaymentIdPresent !== 'boolean') return null;
    return value as unknown as BiltRecordedOutcome;
  } catch {
    return null;
  }
}

/** Store key for a session's recorded outcome (Addendum 1 item 6). Null when `providerRef` is not a UUID. */
export function sessionOutcomeKey(providerRef: string | undefined): string | null {
  if (typeof providerRef !== 'string' || !UUID_RE.test(providerRef)) return null;
  return `bilt-session/${providerRef.toLowerCase()}`;
}

/** Store key marking a `webhook-id` as processed. Hashed, so any id is a safe key. */
export function webhookSeenKey(webhookId: string): string {
  return `bilt-webhook/${createHash('sha256').update(webhookId, 'utf8').digest('hex')}`;
}
