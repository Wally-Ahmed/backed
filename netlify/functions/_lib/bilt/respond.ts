// Bridges Bilt-layer errors to the app's HTTP error shape. Kept apart from
// errors.ts so the adapter itself has no dependency on the core module.
import { DomainError } from '../core/index';
import { BiltError, LOCAL_CODES } from './errors';

const CLIENT_STATUS: Record<string, number> = {
  [LOCAL_CODES.timeout]: 504,
  [LOCAL_CODES.invalidCheckout]: 400,
  [LOCAL_CODES.reconnectRequired]: 409,
  [LOCAL_CODES.signInRejected]: 400,
  [LOCAL_CODES.notConfigured]: 500,
  [LOCAL_CODES.notInSpec]: 501,
};

/**
 * Turns a BiltError into the app's DomainError so the shared `errorResponse`
 * renders it. The browser sees a code and a short message, nothing from Bilt's
 * response body. Anything that is not a BiltError is returned unchanged.
 */
export function toDomainError(err: unknown): unknown {
  if (!(err instanceof BiltError)) return err;
  const status = CLIENT_STATUS[err.code] ?? 502;
  const code = err.code.startsWith('BILT_') ? err.code : `BILT_${err.code}`;
  return new DomainError(code, err.message, status);
}
