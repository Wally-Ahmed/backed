// L3 replaces this file. Interface fixed by BUILD-PLAN.md "Bilt adapter".
import type { BiltMode, Checkout, Member } from '../../../../shared/types';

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
  getCheckoutStatus(ctx: { checkout: Checkout; providerRef?: string; stubStatus?: Checkout['status'] }): Promise<Checkout['status']>;
}

export function getBiltAdapter(_env: Record<string, string | undefined> = process.env): BiltAdapter {
  throw new Error('not implemented: L3');
}
