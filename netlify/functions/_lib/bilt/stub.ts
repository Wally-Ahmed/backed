// Demo stub. Nothing here talks to Bilt. It stands in for a member sign-in
// (which neither Bilt spec defines) and, in stub mode, for Bilt's hosted
// checkout page.
import type { BiltMode, Checkout, Member } from '../../../../shared/types';
import type { BiltAdapter } from './adapter';
import { BiltError, LOCAL_CODES } from './errors';
import { sameOriginPath } from './util';

export const STUB_LABEL = 'Bilt: demo stub, not connected to Bilt';

export function demoMember(): Member {
  return { id: 'demo-member', mode: 'stub', fieldLabel: 'Points balance (demo)', fieldValue: '12,400 pts', pointsBalance: 12400 };
}

export async function stubBeginSignIn(ctx: { origin: string; state: string }): Promise<{ url: string }> {
  return { url: `${ctx.origin}/demo/bilt-signin?state=${encodeURIComponent(ctx.state)}` };
}

export async function stubCompleteSignIn(ctx: { origin: string; query: URLSearchParams }): Promise<{ member: Member }> {
  if (ctx.query.get('code') !== 'stub') {
    throw new BiltError(LOCAL_CODES.signInRejected, 'The demo sign-in was not completed.');
  }
  return { member: demoMember() };
}

/** Only a checkout created in stub mode can carry a stub outcome. */
export function stubCheckoutStatus(checkout: Checkout): Checkout['status'] {
  if (checkout.mode !== 'stub') return 'pending';
  if (checkout.stubOutcome === 'paid') return 'paid';
  if (checkout.stubOutcome === 'cancelled') return 'cancelled';
  return 'pending';
}

/**
 * Gate for the `bilt-stub` function.
 * - Stub mode: every action exists.
 * - Staging: only `signin`, because sign-in is this same stub flow in both
 *   modes (BUILD-PLAN.md Addendum 1 item 1) and the app's sign-in page calls
 *   it. `complete-checkout` and `cancel-checkout` stand in for Bilt's hosted
 *   page, which is real in staging, so there they do not exist (404).
 */
export function stubEndpointEnabled(mode: BiltMode, action?: unknown): boolean {
  return mode === 'stub' || action === 'signin';
}

export function createStubAdapter(): BiltAdapter {
  return {
    mode: 'stub',
    label: STUB_LABEL,
    beginSignIn: stubBeginSignIn,
    completeSignIn: stubCompleteSignIn,
    async createCheckout(ctx) {
      const url =
        `${ctx.origin}/demo/bilt-checkout` +
        `?checkout=${encodeURIComponent(ctx.checkoutId)}` +
        `&item=${encodeURIComponent(ctx.itemName)}` +
        `&amountCents=${encodeURIComponent(String(ctx.amountCents))}` +
        `&return=${encodeURIComponent(sameOriginPath(ctx.returnUrl, ctx.origin))}`;
      return { presentation: { kind: 'redirect', url } };
    },
    async getCheckoutStatus(ctx) {
      return stubCheckoutStatus(ctx.checkout);
    },
  };
}
