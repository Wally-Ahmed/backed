export type Category = 'food' | 'school' | 'humanitarian';
export type CampaignStatus = 'pending' | 'changes_requested' | 'approved' | 'rejected' | 'funded';
export type BiltMode = 'stub' | 'staging';

export interface SponsorPurchaseOffer { itemName: string; priceCents: number; contributionCents: number; contributedCents: number; }
export interface Sponsor { name: string; matchPerSupporterCents: number; matchBudgetCents: number; matchUsedCents: number; purchaseOffer?: SponsorPurchaseOffer; }
export interface Campaign {
  id: string; title: string; category: Category; neighborhood: string; story: string;
  organizer: { name: string; vetted: boolean };
  payee: string; paysFor: string;
  goalPoints: number; pointsRaised: number; supporterCount: number;
  endsAt: string;            // ISO; 30-day limit
  status: CampaignStatus; seeded: boolean;
  sponsor?: Sponsor; fundsUsedNote?: string; reviewNote?: string; createdByMemberId?: string;
}
export interface Donation { id: string; campaignId: string; memberId: string; points: number; newSupporter: boolean; matchCents: number; idempotencyKey: string; createdAt: string; }
export interface SponsorContribution { id: string; campaignId: string; kind: 'match' | 'purchase'; amountCents: number; donationId?: string; checkoutId?: string; createdAt: string; }
export interface Checkout { id: string; campaignId: string; memberId: string; amountCents: number; status: 'pending' | 'paid' | 'failed' | 'cancelled'; credited: boolean; mode: BiltMode; createdAt: string; providerRef?: string; stubOutcome?: 'paid' | 'cancelled'; }
export interface Member { id: string; mode: MemberMode; fieldLabel: string; fieldValue: string; pointsBalance?: number; }
export interface DemoState {
  version: 1; seededAt: string;
  campaigns: Campaign[]; donations: Donation[]; sponsorContributions: SponsorContribution[]; checkouts: Checkout[];
  member: Member | null;
  auth: { pendingState?: string; returnTo?: string; serverOnly?: Record<string, unknown> }; // never sent to the browser
}
export const GOAL_CAP_POINTS = 50_000;
export const CAMPAIGN_DAYS = 30;
export const DONATE_AMOUNTS = [100, 500, 1000, 1400] as const;
export const REVIEW_CHECKLIST = ['organizer_verified','category_allowed','goal_under_cap','clear_pays_for','payee_named','no_personal_data'] as const;
export interface ApiError { error: { code: string; message: string; fields?: Record<string, string> } }

// ---- Additions by L0 (beyond the fixed block above) ----

/**
 * How the member signed in. 'stub' = the labeled demo sign-in. 'live' = the
 * real Bilt Member MCP sign-in (local only, see netlify/functions/_lib/bilt/mcp/).
 * `BiltMode` itself is not widened: it still describes the checkout.
 */
export type MemberMode = BiltMode | 'live';

export interface PublicMember { id: string; mode: MemberMode; fieldLabel: string; fieldValue: string; pointsBalance?: number }

/** `signIn` is present only when it is 'live' (the Member MCP sign-in is on for this request's origin). */
export interface BiltInfo { mode: BiltMode; label: string; signIn?: 'stub' | 'live' }

/** Header name carrying the demo session id on every API call. */
export const DEMO_SESSION_HEADER = 'x-backed-demo-session';

export type ReviewChecklistKey = (typeof REVIEW_CHECKLIST)[number];

export interface MatchResult { unlockedCents: number; newSupporter: boolean; supporterNumber: number; budgetExhausted: boolean }

// campaigns GET (list)
export interface CampaignsResponse { campaigns: Campaign[]; mine: Campaign[]; member: PublicMember | null; bilt: BiltInfo }
// campaigns GET ?id=
export interface CampaignResponse { campaign: Campaign; member: PublicMember | null; bilt: BiltInfo }
// campaigns POST body
export interface CreateCampaignInput { title: string; category: Category; neighborhood: string; goalPoints: number; paysFor: string; payee: string; story?: string }
// campaigns POST 201
export interface CreateCampaignResponse { campaign: Campaign }

// review GET
export interface ReviewQueueResponse { queue: Campaign[] }
// review POST body
export interface ReviewDecision { campaignId: string; decision: 'approve' | 'request_changes' | 'reject'; note?: string; checklist: Record<string, boolean> }
// review POST 200
export interface ReviewResponse { campaign: Campaign }

// donate POST body
export interface DonateInput { campaignId: string; points: number; idempotencyKey: string }
// donate POST 200
export interface DonateResponse { campaign: Campaign; donation: Donation; match: MatchResult; member: PublicMember | null }

// reset-demo POST
export interface ResetDemoResponse { campaigns: Campaign[]; member: null }

// bilt-oauth-start GET
export interface OAuthStartResponse { url: string; mode: BiltMode }

// bilt-member GET / DELETE
export interface BiltMemberResponse { member: PublicMember | null; bilt: BiltInfo }

// bilt-checkout-create POST
export type CheckoutPresentation = { kind: 'redirect'; url: string } | { kind: 'embedded'; params: Record<string, unknown> };
export interface CheckoutCreateInput { campaignId: string }
export interface CheckoutCreateResponse { checkoutId: string; mode: BiltMode; presentation: CheckoutPresentation }

// bilt-checkout-verify POST
export interface CheckoutVerifyInput { checkoutId: string }
export interface CheckoutVerifyResponse { status: Checkout['status']; credited: boolean; alreadyCredited: boolean; campaign: Campaign }

// bilt-stub POST (stub mode only)
export type BiltStubInput =
  | { action: 'signin'; state: string }
  | { action: 'complete-checkout'; checkoutId: string }
  | { action: 'cancel-checkout'; checkoutId: string };
export type BiltStubResponse = { url: string } | { status: Checkout['status'] };
