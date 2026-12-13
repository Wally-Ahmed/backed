// Errors raised by the Bilt layer. They carry a code and an HTTP status only:
// never a response body, a token, a secret or a launch code.
export class BiltError extends Error {
  /** Bilt's `error.code` (checkout-sdk.yml:3820-3824) or a local `BILT_*` code. */
  readonly code: string;
  /** HTTP status Bilt answered with; 0 when there was no response. */
  readonly httpStatus: number;
  /** Bilt's `error.retry` (checkout-sdk.yml:3829-3834); false when unknown. */
  readonly retry: boolean;
  /** Bilt's `error.requestId`, a support correlation id (checkout-sdk.yml:3835-3838). Not a secret. */
  readonly requestId?: string;

  constructor(code: string, message: string, opts: { httpStatus?: number; retry?: boolean; requestId?: string } = {}) {
    super(message);
    this.name = 'BiltError';
    this.code = code;
    this.httpStatus = opts.httpStatus ?? 0;
    this.retry = opts.retry ?? false;
    this.requestId = opts.requestId;
  }
}

/** Local codes (ours, not Bilt's). Bilt's own codes are passed through unchanged. */
export const LOCAL_CODES = {
  notConfigured: 'BILT_NOT_CONFIGURED',
  notInSpec: 'BILT_NOT_IN_SPEC',
  timeout: 'BILT_TIMEOUT',
  network: 'BILT_NETWORK_ERROR',
  tokenFailed: 'BILT_TOKEN_REQUEST_FAILED',
  badResponse: 'BILT_BAD_RESPONSE',
  httpError: 'BILT_HTTP_ERROR',
  launchUnavailable: 'BILT_LAUNCH_UNAVAILABLE',
  sessionMismatch: 'BILT_SESSION_MISMATCH',
  invalidCheckout: 'BILT_INVALID_CHECKOUT',
  reconnectRequired: 'BILT_RECONNECT_REQUIRED',
  signInRejected: 'BILT_SIGNIN_REJECTED',
} as const;
