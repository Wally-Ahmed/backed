// L1 replaces this file. Signatures are fixed by BUILD-PLAN.md "Core".
import type { Campaign, Checkout, DemoState, Donation, Member } from '../../../../shared/types';

export class DomainError extends Error {
  code: string;
  status: number;
  fields?: Record<string, string>;
  constructor(code: string, message: string, status = 400, fields?: Record<string, string>) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.status = status;
    this.fields = fields;
  }
}

export function seedState(_now: Date): DemoState {
  throw new Error('not implemented: L1');
}

export function publicCampaigns(_state: DemoState): Campaign[] {
  throw new Error('not implemented: L1');
}

export function donate(
  _state: DemoState,
  _input: { campaignId: string; memberId: string; points: number; idempotencyKey: string },
  _now: Date,
): {
  state: DemoState;
  donation: Donation;
  campaign: Campaign;
  match: { unlockedCents: number; newSupporter: boolean; supporterNumber: number; budgetExhausted: boolean };
} {
  throw new Error('not implemented: L1');
}

export function createCampaign(
  _state: DemoState,
  _input: unknown,
  _member: Member | null,
  _now: Date,
): { state: DemoState; campaign: Campaign } {
  throw new Error('not implemented: L1');
}

export function reviewCampaign(
  _state: DemoState,
  _input: { campaignId: string; decision: 'approve' | 'request_changes' | 'reject'; note?: string; checklist: Record<string, boolean> },
  _now: Date,
): { state: DemoState; campaign: Campaign } {
  throw new Error('not implemented: L1');
}

export function registerCheckout(_state: DemoState, _checkout: Checkout): DemoState {
  throw new Error('not implemented: L1');
}

export function creditBagPurchase(
  _state: DemoState,
  _input: { checkoutId: string },
  _now: Date,
): { state: DemoState; credited: boolean; alreadyCredited: boolean; campaign: Campaign } {
  throw new Error('not implemented: L1');
}
