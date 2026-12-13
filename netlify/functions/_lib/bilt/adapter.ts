// The ONE interface between Backed and Bilt (BUILD-PLAN.md "Bilt adapter" and
// Addendum 1). Functions never reach Bilt any other way.
//
// Member sign-in is NOT in either Bilt spec (docs/bilt/SPEC-NOTES.md section C),
// so sign-in is the labeled demo stub in every mode and `Member.mode` is always
// 'stub'. `adapter.mode` describes the checkout only.
import type { BiltInfo, BiltMode, Checkout, Member } from '../../../../shared/types';
import { biltConfigDetails, wantsStaging, type BiltEnv } from './config';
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

/** 'stub' unless BILT_MODE=staging AND every staging variable is set and usable. */
export function getBiltAdapter(env: BiltEnv = process.env): BiltAdapter {
  if (wantsStaging(env) && biltConfigDetails(env).length === 0) return createStagingAdapter(env);
  return createStubAdapter();
}

/** `{ mode, label }` for API responses; the label is shown on screen as is. */
export function biltInfo(env: BiltEnv = process.env): BiltInfo {
  const staging = wantsStaging(env) && biltConfigDetails(env).length === 0;
  return staging ? { mode: 'staging', label: STAGING_LABEL } : { mode: 'stub', label: STUB_LABEL };
}

/** The webhook receiver exists only with the staging adapter AND a verification key configured. */
export function biltWebhookEnabled(env: BiltEnv = process.env): boolean {
  return wantsStaging(env) && biltConfigDetails(env).length === 0 && webhookKeyConfigured(env);
}
