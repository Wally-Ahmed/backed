/**
 * Sponsor calculator: is sponsoring a Backed campaign worth it for a local business?
 *
 * ASSUMED reading (the v6 proposal gives the outputs for the defaults, not the formula):
 *   total sponsor cost       = donorCap x (matchPerDonor + perPurchaseContribution)
 *   incremental contribution = incrementalPurchases x (avgTicket - variableCost)
 *   incremental profit       = contribution - cost
 *   return on sponsorship    = profit / cost            (0 when cost is 0)
 *   break-even purchases     = ceil(cost / (avgTicket - variableCost))  (Infinity when the margin is 0 or less)
 * Defaults reproduce v6: cost $250, contribution $280, profit $30, return 12%, break-even 32.
 * All figures are illustrative assumptions, not Bilt or sponsor data.
 */

export interface SponsorInputs {
  /** Dollars the sponsor matches per new supporter. */
  matchPerDonor: number;
  /** Most new supporters the sponsor will match. */
  donorCap: number;
  /** Dollars the sponsor adds per sponsored purchase. */
  perPurchaseContribution: number;
  /** Average ticket in dollars. */
  avgTicket: number;
  /** Variable cost per purchase in dollars. */
  variableCost: number;
  /** Extra purchases the sponsorship brings in. */
  incrementalPurchases: number;
}

export interface SponsorOutputs {
  totalSponsorCost: number;
  incrementalContribution: number;
  incrementalProfit: number;
  /** Fraction, e.g. 0.12 for 12%. */
  returnOnSponsorship: number;
  /** Whole purchases, rounded up; Infinity when the margin per purchase is 0 or less. */
  breakEvenPurchases: number;
}

export const DEFAULT_SPONSOR_INPUTS: SponsorInputs = Object.freeze({
  matchPerDonor: 3,
  donorCap: 50,
  perPurchaseContribution: 2,
  avgTicket: 12,
  variableCost: 4,
  incrementalPurchases: 35,
});

/** Negative, NaN or infinite inputs count as 0. */
function clean(n: number): number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0;
}

/** Round to cents to avoid float noise like 30.000000000000004. */
function cents(n: number): number {
  return Math.round(n * 100) / 100;
}

export function sponsorImpact(inputs: SponsorInputs): SponsorOutputs {
  const matchPerDonor = clean(inputs.matchPerDonor);
  const donorCap = clean(inputs.donorCap);
  const perPurchase = clean(inputs.perPurchaseContribution);
  const avgTicket = clean(inputs.avgTicket);
  const variableCost = clean(inputs.variableCost);
  const purchases = clean(inputs.incrementalPurchases);

  const margin = avgTicket - variableCost;
  const totalSponsorCost = cents(donorCap * (matchPerDonor + perPurchase));
  const incrementalContribution = cents(purchases * margin);
  const incrementalProfit = cents(incrementalContribution - totalSponsorCost);
  const returnOnSponsorship = totalSponsorCost > 0 ? Math.round((incrementalProfit / totalSponsorCost) * 10000) / 10000 : 0;
  const breakEvenPurchases =
    margin <= 0 ? Infinity : totalSponsorCost <= 0 ? 0 : Math.ceil(Math.round((totalSponsorCost / margin) * 1e6) / 1e6);

  return { totalSponsorCost, incrementalContribution, incrementalProfit, returnOnSponsorship, breakEvenPurchases };
}
