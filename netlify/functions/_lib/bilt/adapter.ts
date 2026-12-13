// The ONE interface between Backed and Bilt (BUILD-PLAN.md "Bilt adapter" and
// Addendum 1). Functions never reach Bilt any other way.
//
// Member sign-in is NOT in either Bilt spec (docs/bilt/SPEC-NOTES.md section C),
// so the adapter's own sign-in is the labeled demo stub in every mode.
// `adapter.mode` describes the checkout only.
//
// Sign-in is chosen separately, by `getSignInProvider(env, origin)` (./mcp/provider):
// the demo stub, or, only with BILT_MEMBER_SIGNIN=mcp on one of the two redirect
// origins the hackathon guide allows, the live Bilt Member MCP sign-in. The
// sign-in functions use that provider; the adapter's `beginSignIn` and
// `completeSignIn` below are no longer called by them.
import type { BiltInfo, BiltMode, Checkout, Member } from '../../../../shared/types';
import { biltConfigDetails, wantsStaging, type BiltEnv } from './config';
import { liveSignInEnabled } from './mcp/constants';
import { createStagingAdapter, STAGING_LABEL } from './staging';
import { createStubAdapter, STUB_LABEL } from './stub';
import { webhookKeyConfigured, type BiltRecordedOutcome } from './webhook';

export interface BiltAdapter {
  readonly mode: BiltMode;
  readonly label: string;
  beginSignIn(ctx: { origin: string; state: string }): Promise<{ url: string }>;
  completeSignIn(ctx: { origin: string; query: URLSearchParams }): Promise<{ member: Member; serverOnly?: Record<string, unknown> }>;
  createCheckout(ctx: {
    origin: string;
    checkoutId: string;
    campaignId: string;
    itemName: string;
    amountCents: number;
    returnUrl: string;
    member: Member;
    serverOnly?: Record<string, unknown>;
  }): Promise<{
    presentation: { kind: 'redirect'; url: string } | { kind: 'embedded'; params: Record<string, unknown> };
    providerRef?: string;
  }>;
  getCheckoutStatus(ctx: {
    checkout: Checkout;
    providerRef?: string;
    stubStatus?: Checkout['status'];
    /**
     * Addition to the plan's interface (optional, staging only): the outcome a
     * verified `checkout.session.*` webhook recorded for this `providerRef`,
     * read from the store by `bilt-checkout-verify`. It comes from our store,
     * never from the browser.
     */
    recordedOutcome?: BiltRecordedOutcome | null;
  }): Promise<Checkout['status']>;
}

export { biltConfigDetails, biltConfigProblems, STAGING_REQUIRED_VARS, wantsStaging } from './config';
export type { BiltConfigProblem, BiltEnv } from './config';
export { getSignInProvider } from './mcp/provider';
export type { SignInKind, SignInProvider } from './mcp/provider';

/** 'stub' unless BILT_MODE=staging AND every staging variable is set and usable. */
export function getBiltAdapter(env: BiltEnv = process.env): BiltAdapter {
  if (wantsStaging(env) && biltConfigDetails(env).length === 0) return createStagingAdapter(env);
  return createStubAdapter();
}

export const LIVE_SIGNIN_WORDING = 'Sign-in: live Bilt Member MCP';

/** The label when the live sign-in is on: the checkout part as it is, the sign-in wording replaced. */
export function liveSignInLabel(mode: BiltMode): string {
  if (mode !== 'staging') return `Bilt checkout: demo stub. ${LIVE_SIGNIN_WORDING}`;
  const checkoutPart = STAGING_LABEL.replace(/[.\s]*Sign-in is a demo stub\.?\s*$/, '');
  return `${checkoutPart}. ${LIVE_SIGNIN_WORDING}`;
}

/**
 * `{ mode, label }` for API responses; the label is shown on screen as is.
 * With `origin` (the request's own origin), and only when the live Member MCP
 * sign-in would be used for it, the label names that sign-in and `signIn` is
 * 'live'. In every other case the result is exactly as before, with no `signIn`.
 */
export function biltInfo(env: BiltEnv = process.env, origin?: string): BiltInfo {
  const staging = wantsStaging(env) && biltConfigDetails(env).length === 0;
  const mode: BiltMode = staging ? 'staging' : 'stub';
  if (liveSignInEnabled(env, origin)) return { mode, label: liveSignInLabel(mode), signIn: 'live' };
  return staging ? { mode: 'staging', label: STAGING_LABEL } : { mode: 'stub', label: STUB_LABEL };
}

/** The webhook receiver exists only with the staging adapter AND a verification key configured. */
export function biltWebhookEnabled(env: BiltEnv = process.env): boolean {
  return wantsStaging(env) && biltConfigDetails(env).length === 0 && webhookKeyConfigured(env);
}
