// The single doorway for outbound requests to Bilt. Every call the staging
// adapter makes goes through `biltRequest`, which uses one injectable fetch so
// tests never touch the network. Nothing here logs: not URLs, not headers, not
// bodies.
import { BiltError, LOCAL_CODES } from './errors';

export type BiltFetch = (input: string, init: RequestInit) => Promise<Response>;

export const DEFAULT_TIMEOUT_MS = 10_000;

const realFetch: BiltFetch = (input, init) => globalThis.fetch(input, init);
let fetchImpl: BiltFetch = realFetch;
let timeoutMs = DEFAULT_TIMEOUT_MS;

/** Tests only: replace the outbound fetch (null restores the real one). */
export function setBiltFetchForTests(fn: BiltFetch | null): void {
  fetchImpl = fn ?? realFetch;
}

/** Tests only: shorten the request timeout (null restores the default). */
export function setBiltTimeoutForTests(ms: number | null): void {
  timeoutMs = ms ?? DEFAULT_TIMEOUT_MS;
}

export interface BiltHttpResult {
  status: number;
  ok: boolean;
  /** Parsed JSON body, or null when the body is empty or not JSON. */
  body: unknown;
}

/**
 * Sends one request with a timeout. Returns the status and parsed JSON for any
 * HTTP answer; throws BiltError only when there is no answer at all (timeout or
 * network failure). `what` is a short label used in error messages; the URL,
 * headers and bodies never appear in them.
 */
export async function biltRequest(what: string, url: string, init: RequestInit): Promise<BiltHttpResult> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  try {
    // redirect: 'error' so a client secret or bearer token is never re-sent to
    // a host we did not configure.
    const res = await fetchImpl(url, { ...init, signal: controller.signal, redirect: 'error' });
    const text = await res.text();
    let body: unknown = null;
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        body = null;
      }
    }
    return { status: res.status, ok: res.ok, body };
  } catch {
    // The underlying error is deliberately dropped: it can carry the URL.
    if (timedOut) throw new BiltError(LOCAL_CODES.timeout, `Bilt did not answer in time (${what}).`);
    throw new BiltError(LOCAL_CODES.network, `Could not reach Bilt (${what}).`);
  } finally {
    clearTimeout(timer);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Builds the BiltError for a non-2xx partner-API answer from the spec's error
 * envelope `{ error: { code, message, retry, requestId, source? } }`
 * (checkout-sdk.yml:192-204, :3796-3838). Only `code`, `retry` and `requestId`
 * are kept; `message` is dropped (the spec says not to branch on it, and we
 * keep response text out of logs and out of the browser).
 */
export function errorFromEnvelope(what: string, result: BiltHttpResult): BiltError {
  const detail = isRecord(result.body) && isRecord(result.body.error) ? result.body.error : null;
  const rawCode = detail && typeof detail.code === 'string' ? detail.code : '';
  // `code` pattern: checkout-sdk.yml:3822.
  const code = /^[A-Z][A-Z0-9_]{0,63}$/.test(rawCode) ? rawCode : LOCAL_CODES.httpError;
  const retry = detail?.retry === true;
  const rawRequestId = detail && typeof detail.requestId === 'string' ? detail.requestId : '';
  const requestId = /^[A-Za-z0-9_.:-]{1,128}$/.test(rawRequestId) ? rawRequestId : undefined;
  return new BiltError(code, `Bilt answered ${result.status} ${code} (${what}).`, {
    httpStatus: result.status,
    retry,
    requestId,
  });
}

export { isRecord };
