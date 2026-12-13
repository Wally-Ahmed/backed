// Backed core domain (leg L1). Pure functions: no I/O, no clock (`now` is passed in),
// no randomness except record ids. No function mutates the state it is given;
// each one works on a deep copy and returns that copy as the new state.
//
// Money rules enforced here (BUILD-PLAN.md "Rules the code enforces"):
//  1. Only `approved` campaigns accept points.
//  2. A sponsor match is allocated only for a NEW supporter, exactly once.
//  3. `matchUsedCents` never exceeds `matchBudgetCents`.
//  4. A repeated idempotency key returns the first result and changes nothing.
//  5. `pointsRaised` never exceeds `goalPoints`; reaching the goal sets `funded`.
//  6. A bag purchase is credited at most once per checkout, only when its stored status is `paid`.
//  7. Goal is 1 to 50,000 points; category is one of three; a campaign ends 30 days after approval
//     and takes no points after its end date.
//  8. Points only leave the member's own shown balance and go to the campaign total.
import { randomUUID } from 'node:crypto';
import { seedCampaigns } from '../../../../shared/seed';
import { CAMPAIGN_DAYS, GOAL_CAP_POINTS, REVIEW_CHECKLIST } from '../../../../shared/types';
import type {
  Campaign,
  Category,
  Checkout,
  DemoState,
  Donation,
  MatchResult,
  Member,
  SponsorContribution,
} from '../../../../shared/types';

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

/**
 * A donation as stored in the ledger. The two extra fields are not on the shared
 * `Donation` type; they let an idempotent replay return the first `match` result exactly.
 */
export interface StoredDonation extends Donation {
  supporterNumber?: number;
  budgetExhausted?: boolean;
}

export const MAX_DONATION_POINTS = 50_000;
const DAY_MS = 24 * 60 * 60 * 1000;
const CATEGORIES: readonly Category[] = ['food', 'school', 'humanitarian'];
const PUBLIC_STATUSES: ReadonlySet<string> = new Set(['approved', 'funded']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function copy<T>(value: T): T {
  return structuredClone(value);
}

function validation(fields: Record<string, string>): DomainError {
  const first = Object.values(fields)[0] ?? 'Invalid input.';
  return new DomainError('VALIDATION', first, 400, fields);
}

function addDays(now: Date, days: number): string {
  return new Date(now.getTime() + days * DAY_MS).toISOString();
}

/** Re-renders the member's shown balance, e.g. "12,300 pts". */
export function formatPoints(balance: number): string {
  return `${balance.toLocaleString('en-US')} pts`;
}

// ---------------------------------------------------------------- reads

export function seedState(now: Date): DemoState {
  return {
    version: 1,
    seededAt: now.toISOString(),
    campaigns: seedCampaigns(now),
    donations: [],
    sponsorContributions: [],
    checkouts: [],
    member: null,
    auth: {},
  };
}

/** Campaigns anyone can see: approved and funded. */
export function publicCampaigns(state: DemoState): Campaign[] {
  return state.campaigns.filter((c) => PUBLIC_STATUSES.has(c.status));
}

export function isPublicCampaign(campaign: Campaign): boolean {
  return PUBLIC_STATUSES.has(campaign.status);
}

/** The reviewer queue: pending and changes_requested. */
export function reviewQueue(state: DemoState): Campaign[] {
  return state.campaigns.filter((c) => c.status === 'pending' || c.status === 'changes_requested');
}

/** A member's own campaigns that are not public (pending, changes requested or rejected). */
export function memberCampaigns(state: DemoState, memberId: string): Campaign[] {
  return state.campaigns.filter((c) => c.createdByMemberId === memberId && !PUBLIC_STATUSES.has(c.status));
}

export function findCampaign(state: DemoState, id: string): Campaign | undefined {
  return state.campaigns.find((c) => c.id === id);
}

export function findCheckout(state: DemoState, id: string): Checkout | undefined {
  return state.checkouts.find((c) => c.id === id);
}

/**
 * The member to store when a sign-in connects it. A shown points balance is not taken as
 * given: it is the sign-in's starting balance minus every point this member id has already
 * given in this session's ledger, rendered the way `donate` renders it. So disconnecting and
 * connecting again never gives points back (rule 8); only a reset, which empties the ledger,
 * restores the starting balance. A member without a numeric balance is returned unchanged.
 */
export function memberWithLedgerBalance(state: DemoState, member: Member): Member {
  if (typeof member.pointsBalance !== 'number') return member;
  const given = state.donations.reduce((sum, d) => (d.memberId === member.id ? sum + d.points : sum), 0);
  const pointsBalance = Math.max(0, member.pointsBalance - given);
  return { ...member, pointsBalance, fieldValue: formatPoints(pointsBalance) };
}

// ---------------------------------------------------------------- donate

export function donate(
  state: DemoState,
  input: { campaignId: string; memberId: string; points: number; idempotencyKey: string },
  now: Date,
): { state: DemoState; donation: Donation; campaign: Campaign; match: MatchResult } {
  const raw: Record<string, unknown> = isRecord(input) ? input : {};
  const { campaignId, memberId, points, idempotencyKey } = raw;

  const fields: Record<string, string> = {};
  if (typeof campaignId !== 'string' || campaignId.length === 0) fields.campaignId = 'Choose a campaign.';
  if (typeof points !== 'number' || !Number.isInteger(points) || points < 1 || points > MAX_DONATION_POINTS) {
    fields.points = `Points must be a whole number from 1 to ${MAX_DONATION_POINTS.toLocaleString('en-US')}.`;
  }
  if (typeof idempotencyKey !== 'string' || idempotencyKey.length < 8 || idempotencyKey.length > 100) {
    fields.idempotencyKey = 'idempotencyKey is required (8 to 100 characters).';
  }
  if (Object.keys(fields).length > 0) throw validation(fields);
  if (typeof memberId !== 'string' || memberId.length === 0) {
    throw new DomainError('NOT_CONNECTED', 'Connect a member before giving points.', 401);
  }
  const cid = campaignId as string;
  const key = idempotencyKey as string;
  const requested = points as number;

  // Rule 4. Checked before anything else, so a retry of the donation that funded the
  // campaign (or used up the balance) still gets the first result back.
  const earlier = (state.donations as StoredDonation[]).find((d) => d.memberId === memberId && d.idempotencyKey === key);
  if (earlier) {
    const current = findCampaign(state, earlier.campaignId);
    if (!current) throw new DomainError('NOT_FOUND', 'Campaign not found.', 404);
    const sponsor = current.sponsor;
    return {
      state,
      donation: copy(earlier),
      campaign: copy(current),
      match: {
        unlockedCents: earlier.matchCents,
        newSupporter: earlier.newSupporter,
        supporterNumber: earlier.supporterNumber ?? current.supporterCount,
        budgetExhausted: earlier.budgetExhausted ?? (sponsor ? sponsor.matchUsedCents >= sponsor.matchBudgetCents : false),
      },
    };
  }

  const next = copy(state);
  const campaign = next.campaigns.find((c) => c.id === cid);
  if (!campaign) throw new DomainError('NOT_FOUND', 'Campaign not found.', 404);

  // Rule 1 and rule 5.
  if (campaign.status === 'funded') {
    throw new DomainError('CAMPAIGN_FUNDED', 'This campaign has reached its goal and is not taking more points.', 409);
  }
  if (campaign.status !== 'approved') {
    throw new DomainError('CAMPAIGN_NOT_APPROVED', 'Only approved campaigns accept points.', 409);
  }
  const remaining = campaign.goalPoints - campaign.pointsRaised;
  if (remaining <= 0) {
    throw new DomainError('CAMPAIGN_FUNDED', 'This campaign has reached its goal and is not taking more points.', 409);
  }
  // Rule 7: a campaign takes points only until its end date. (A replay of an earlier
  // donation was already answered above, so it still gets its first result.)
  if (now.getTime() > new Date(campaign.endsAt).getTime()) {
    throw new DomainError('CAMPAIGN_ENDED', 'This campaign has ended.', 409);
  }

  // Rule 8. The balance check uses the points asked for; the deduction uses the points given.
  const member = next.member && next.member.id === memberId ? next.member : null;
  if (member && typeof member.pointsBalance === 'number' && requested > member.pointsBalance) {
    throw new DomainError(
      'INSUFFICIENT_POINTS',
      `You have ${member.pointsBalance.toLocaleString('en-US')} points, which is less than ${requested.toLocaleString('en-US')}.`,
      400,
      { points: 'More points than your balance.' },
    );
  }

  const given = Math.min(requested, remaining);
  campaign.pointsRaised += given;
  if (campaign.pointsRaised >= campaign.goalPoints) {
    campaign.pointsRaised = campaign.goalPoints;
    campaign.status = 'funded';
  }

  // Rule 2: new supporter = this member's first donation to this campaign.
  const newSupporter = !next.donations.some((d) => d.memberId === memberId && d.campaignId === cid);
  if (newSupporter) campaign.supporterCount += 1;

  // Rule 3: the match is capped by what is left of the sponsor budget.
  const donationId = `don_${randomUUID()}`;
  const createdAt = now.toISOString();
  let matchCents = 0;
  const sponsor = campaign.sponsor;
  if (newSupporter && sponsor) {
    const budgetLeft = Math.max(0, sponsor.matchBudgetCents - sponsor.matchUsedCents);
    matchCents = Math.max(0, Math.min(sponsor.matchPerSupporterCents, budgetLeft));
    if (matchCents > 0) {
      sponsor.matchUsedCents += matchCents;
      const contribution: SponsorContribution = {
        id: `sc_${randomUUID()}`,
        campaignId: cid,
        kind: 'match',
        amountCents: matchCents,
        donationId,
        createdAt,
      };
      next.sponsorContributions.push(contribution);
    }
  }

  if (member && typeof member.pointsBalance === 'number') {
    member.pointsBalance -= given;
    member.fieldValue = formatPoints(member.pointsBalance);
  }

  const match: MatchResult = {
    unlockedCents: matchCents,
    newSupporter,
    supporterNumber: campaign.supporterCount,
    budgetExhausted: sponsor ? sponsor.matchUsedCents >= sponsor.matchBudgetCents : false,
  };
  const donation: StoredDonation = {
    id: donationId,
    campaignId: cid,
    memberId,
    points: given,
    newSupporter,
    matchCents,
    idempotencyKey: key,
    createdAt,
    supporterNumber: match.supporterNumber,
    budgetExhausted: match.budgetExhausted,
  };
  next.donations.push(donation);

  return { state: next, donation: copy(donation), campaign: copy(campaign), match };
}

// ---------------------------------------------------------------- create

function textField(
  raw: Record<string, unknown>,
  name: string,
  label: string,
  min: number,
  max: number,
  fields: Record<string, string>,
): string {
  const value = raw[name];
  if (typeof value !== 'string') {
    fields[name] = `${label} is required.`;
    return '';
  }
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max) {
    fields[name] = `${label} must be ${min} to ${max} characters.`;
  }
  return trimmed;
}

function slugify(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  return slug || 'campaign';
}

function newCampaignId(state: DemoState, title: string): string {
  const base = slugify(title);
  for (let i = 0; i < 20; i += 1) {
    const id = `${base}-${randomUUID().replace(/-/g, '').slice(0, 8)}`;
    if (!state.campaigns.some((c) => c.id === id)) return id;
  }
  return `${base}-${randomUUID()}`;
}

export function createCampaign(
  state: DemoState,
  input: unknown,
  member: Member | null,
  now: Date,
): { state: DemoState; campaign: Campaign } {
  if (!member) throw new DomainError('NOT_CONNECTED', 'Connect a member before starting a campaign.', 401);
  if (!isRecord(input)) throw new DomainError('VALIDATION', 'Send the campaign as a JSON object.', 400, {});

  const fields: Record<string, string> = {};
  const title = textField(input, 'title', 'Title', 3, 80, fields);

  const category = input.category;
  if (typeof category !== 'string' || !CATEGORIES.includes(category as Category)) {
    fields.category = 'Category must be food, school or humanitarian.';
  }

  const neighborhood = textField(input, 'neighborhood', 'Neighborhood', 2, 60, fields);

  const goalPoints = input.goalPoints;
  if (typeof goalPoints !== 'number' || !Number.isInteger(goalPoints) || goalPoints < 1) {
    fields.goalPoints = 'Goal must be a whole number of points, at least 1.';
  } else if (goalPoints > GOAL_CAP_POINTS) {
    fields.goalPoints = `Goal is over the cap. The cap is ${GOAL_CAP_POINTS.toLocaleString('en-US')} points.`;
  }

  const paysFor = textField(input, 'paysFor', 'What the points pay for', 10, 300, fields);
  const payee = textField(input, 'payee', 'Payee', 2, 80, fields);

  let story = '';
  if (input.story !== undefined && input.story !== null) {
    if (typeof input.story !== 'string') {
      fields.story = 'Story must be text.';
    } else {
      story = input.story.trim();
      if (story.length > 600) fields.story = 'Story must be 600 characters or fewer.';
    }
  }

  if (Object.keys(fields).length > 0) throw validation(fields);

  const next = copy(state);
  const campaign: Campaign = {
    id: newCampaignId(next, title),
    title,
    category: category as Category,
    neighborhood,
    story,
    organizer: { name: member.mode === 'stub' ? 'Demo member' : member.fieldValue, vetted: false },
    payee,
    paysFor,
    goalPoints: goalPoints as number,
    pointsRaised: 0,
    supporterCount: 0,
    endsAt: addDays(now, CAMPAIGN_DAYS), // set again on approval
    status: 'pending',
    seeded: false,
    createdByMemberId: member.id,
  };
  next.campaigns.push(campaign);
  return { state: next, campaign: copy(campaign) };
}

// ---------------------------------------------------------------- review

export function reviewCampaign(
  state: DemoState,
  input: { campaignId: string; decision: 'approve' | 'request_changes' | 'reject'; note?: string; checklist: Record<string, boolean> },
  now: Date,
): { state: DemoState; campaign: Campaign } {
  const raw: Record<string, unknown> = isRecord(input) ? input : {};
  const { campaignId, decision } = raw;
  if (typeof campaignId !== 'string' || campaignId.length === 0) {
    throw validation({ campaignId: 'Choose a campaign to review.' });
  }
  if (decision !== 'approve' && decision !== 'request_changes' && decision !== 'reject') {
    throw validation({ decision: 'Decision must be approve, request_changes or reject.' });
  }
  if (raw.note !== undefined && raw.note !== null && typeof raw.note !== 'string') {
    throw validation({ note: 'Note must be text.' });
  }
  const note = typeof raw.note === 'string' ? raw.note.trim() : '';

  const next = copy(state);
  const campaign = next.campaigns.find((c) => c.id === campaignId);
  if (!campaign) throw new DomainError('NOT_FOUND', 'Campaign not found.', 404);
  if (campaign.status !== 'pending' && campaign.status !== 'changes_requested') {
    throw new DomainError('NOT_REVIEWABLE', `This campaign is ${campaign.status} and cannot be reviewed again.`, 409);
  }

  if (decision === 'approve') {
    const checklist = isRecord(raw.checklist) ? raw.checklist : {};
    const missing = REVIEW_CHECKLIST.filter((k) => checklist[k] !== true);
    if (missing.length > 0) {
      const fields: Record<string, string> = {};
      for (const k of missing) fields[k] = 'This check must be ticked before approval.';
      throw new DomainError('CHECKLIST_INCOMPLETE', 'Every checklist item must be ticked before approval.', 400, fields);
    }
    // Rule 7 holds at creation; re-checked here so nothing over the cap can ever go public.
    if (!Number.isInteger(campaign.goalPoints) || campaign.goalPoints < 1 || campaign.goalPoints > GOAL_CAP_POINTS) {
      throw new DomainError('GOAL_OVER_CAP', `The goal must be 1 to ${GOAL_CAP_POINTS.toLocaleString('en-US')} points.`, 400);
    }
    campaign.status = 'approved';
    campaign.organizer = { ...campaign.organizer, vetted: true };
    campaign.endsAt = addDays(now, CAMPAIGN_DAYS);
    delete campaign.reviewNote;
  } else if (decision === 'request_changes') {
    if (note.length < 3 || note.length > 300) {
      throw validation({ note: 'A note of 3 to 300 characters is needed when requesting changes.' });
    }
    campaign.status = 'changes_requested';
    campaign.reviewNote = note;
  } else {
    if (note.length > 300) throw validation({ note: 'Note must be 300 characters or fewer.' });
    campaign.status = 'rejected';
    if (note.length > 0) campaign.reviewNote = note;
    else delete campaign.reviewNote;
  }

  return { state: next, campaign: copy(campaign) };
}

// ---------------------------------------------------------------- bag purchase checkouts

export function registerCheckout(state: DemoState, checkout: Checkout): DemoState {
  if (!isRecord(checkout) || typeof checkout.id !== 'string' || checkout.id.length === 0) {
    throw new DomainError('BAD_CHECKOUT', 'A checkout needs an id.', 400);
  }
  if (state.checkouts.some((c) => c.id === checkout.id)) {
    throw new DomainError('DUPLICATE_CHECKOUT', 'This checkout is already registered.', 409);
  }
  const campaign = findCampaign(state, checkout.campaignId);
  if (!campaign) throw new DomainError('NOT_FOUND', 'Campaign not found.', 404);
  if (campaign.status !== 'approved') {
    throw new DomainError('CAMPAIGN_NOT_APPROVED', 'Only approved campaigns take sponsor purchases.', 409);
  }
  if (!campaign.sponsor?.purchaseOffer) {
    throw new DomainError('NO_PURCHASE_OFFER', 'This campaign has no sponsor purchase offer.', 409);
  }
  const next = copy(state);
  next.checkouts.push(copy(checkout)); // deep copy keeps any extra fields (providerRef, stubOutcome, ...)
  return next;
}

/**
 * Returns a new state with `patch` merged into the checkout. `id` and `credited` cannot be
 * patched: only `creditBagPurchase` sets `credited`.
 */
export function updateCheckout(state: DemoState, id: string, patch: Partial<Checkout> & Record<string, unknown>): DemoState {
  const index = state.checkouts.findIndex((c) => c.id === id);
  if (index < 0) throw new DomainError('NOT_FOUND', 'Checkout not found.', 404);
  const next = copy(state);
  const current = next.checkouts[index];
  const safe: Record<string, unknown> = { ...copy(isRecord(patch) ? patch : {}) };
  delete safe.id;
  delete safe.credited;
  next.checkouts[index] = { ...current, ...safe } as Checkout;
  return next;
}

export function creditBagPurchase(
  state: DemoState,
  input: { checkoutId: string },
  now: Date,
): { state: DemoState; credited: boolean; alreadyCredited: boolean; campaign: Campaign } {
  const checkoutId = isRecord(input) ? input.checkoutId : undefined;
  if (typeof checkoutId !== 'string' || checkoutId.length === 0) {
    throw new DomainError('NOT_FOUND', 'Checkout not found.', 404);
  }
  const stored = findCheckout(state, checkoutId);
  if (!stored) throw new DomainError('NOT_FOUND', 'Checkout not found.', 404);
  const current = findCampaign(state, stored.campaignId);
  if (!current) throw new DomainError('NOT_FOUND', 'Campaign not found.', 404);

  // Rule 6: at most once per checkout, and only when the stored status is `paid`.
  if (stored.credited === true) {
    return { state, credited: false, alreadyCredited: true, campaign: copy(current) };
  }
  if (stored.status !== 'paid') {
    return { state, credited: false, alreadyCredited: false, campaign: copy(current) };
  }

  const next = copy(state);
  const checkout = next.checkouts.find((c) => c.id === checkoutId) as Checkout;
  const campaign = next.campaigns.find((c) => c.id === checkout.campaignId) as Campaign;
  const offer = campaign.sponsor?.purchaseOffer;
  if (!offer) throw new DomainError('NO_PURCHASE_OFFER', 'This campaign has no sponsor purchase offer.', 409);

  // The campaign status is deliberately not re-checked: a purchase that was paid still
  // counts if the campaign reached its goal in the meantime.
  const amountCents = Math.max(0, offer.contributionCents);
  offer.contributedCents += amountCents;
  checkout.credited = true;
  const contribution: SponsorContribution = {
    id: `sc_${randomUUID()}`,
    campaignId: campaign.id,
    kind: 'purchase',
    amountCents,
    checkoutId,
    createdAt: now.toISOString(),
  };
  next.sponsorContributions.push(contribution);

  return { state: next, credited: true, alreadyCredited: false, campaign: copy(campaign) };
}
