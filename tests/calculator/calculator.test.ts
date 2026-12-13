import { describe, expect, it } from 'vitest';
import { DEFAULT_SPONSOR_INPUTS, sponsorImpact } from '../../shared/calculator';

describe('sponsorImpact', () => {
  it('defaults reproduce the v6 figures exactly', () => {
    const out = sponsorImpact(DEFAULT_SPONSOR_INPUTS);
    expect(out.totalSponsorCost).toBe(250);
    expect(out.incrementalContribution).toBe(280);
    expect(out.incrementalProfit).toBe(30);
    expect(out.returnOnSponsorship).toBe(0.12);
    expect(out.breakEvenPurchases).toBe(32);
  });

  it('defaults are the documented values', () => {
    expect(DEFAULT_SPONSOR_INPUTS).toEqual({
      matchPerDonor: 3,
      donorCap: 50,
      perPurchaseContribution: 2,
      avgTicket: 12,
      variableCost: 4,
      incrementalPurchases: 35,
    });
  });

  it('a $5 match makes the profit negative', () => {
    const out = sponsorImpact({ ...DEFAULT_SPONSOR_INPUTS, matchPerDonor: 5 });
    expect(out.totalSponsorCost).toBe(350);
    expect(out.incrementalProfit).toBe(-70);
    expect(out.incrementalProfit).toBeLessThan(0);
    expect(out.returnOnSponsorship).toBe(-0.2);
    expect(out.breakEvenPurchases).toBe(44);
  });

  it('zero or negative margin gives Infinity break-even', () => {
    expect(sponsorImpact({ ...DEFAULT_SPONSOR_INPUTS, variableCost: 12 }).breakEvenPurchases).toBe(Infinity);
    expect(sponsorImpact({ ...DEFAULT_SPONSOR_INPUTS, variableCost: 20 }).breakEvenPurchases).toBe(Infinity);
  });

  it('zero cost gives return 0 and break-even 0', () => {
    const out = sponsorImpact({ ...DEFAULT_SPONSOR_INPUTS, donorCap: 0 });
    expect(out.totalSponsorCost).toBe(0);
    expect(out.returnOnSponsorship).toBe(0);
    expect(out.incrementalProfit).toBe(280);
    expect(out.breakEvenPurchases).toBe(0);
  });

  it('break-even rounds up to whole purchases', () => {
    // cost 250 / margin 8 = 31.25 -> 32; exact division stays exact
    expect(sponsorImpact({ ...DEFAULT_SPONSOR_INPUTS, avgTicket: 9, variableCost: 4 }).breakEvenPurchases).toBe(50);
  });

  it('negative and non-finite inputs are treated as 0 and never produce NaN', () => {
    const out = sponsorImpact({
      matchPerDonor: -3,
      donorCap: Number.NaN,
      perPurchaseContribution: Number.POSITIVE_INFINITY,
      avgTicket: 12,
      variableCost: -4,
      incrementalPurchases: -10,
    });
    expect(out.totalSponsorCost).toBe(0);
    expect(out.incrementalContribution).toBe(0);
    expect(out.incrementalProfit).toBe(0);
    expect(out.returnOnSponsorship).toBe(0);
    expect(out.breakEvenPurchases).toBe(0);
    for (const v of Object.values(out)) expect(Number.isNaN(v)).toBe(false);
  });
});
