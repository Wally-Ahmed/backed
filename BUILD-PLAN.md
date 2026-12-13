# Backed: build plan

Source of truth: the project proposal v6 ("How we build it" priorities, constraints and "done" criteria). Bilt API facts come only from the two live specs (`partner-api.yml`, `checkout-sdk.yml` at developers.bilt.com/docs/specs/). Nothing else.

The ask (Wally, Sun 12/13 12:10 AM): "Start the build"; "this will be the foundation of the build and we should not worry about the previous draft as it would mess up context". Demo payment (Sat 12/12 11:45 PM): a purchase that gives nothing back, like a donation. Build first, credentials after.

Deadline: working demo by about 6:30 AM. First vertical slice by about 2:00 AM. Feature freeze about 4:45 AM.

## Stack

- Vite + React 18 + TypeScript, react-router-dom. Tests: vitest (node environment only).
- Server: Netlify Functions (v2 format: `export default async (req: Request) => Response`) in `netlify/functions/`. Shared server code in `netlify/functions/_lib/`.
- Local dev: `npm run dev` = Vite dev server on port 5273 with a small plugin (`dev/functions-shim.ts`) that mounts each function at `/.netlify/functions/<name>`. No netlify-cli (disk is tight). `netlify dev` and deployed behaviour are ASSUMED until Wally deploys.
- Store: one JSON document per demo session, behind a key-value `Store` interface. Memory (tests), file (`BACKED_DATA_DIR`, default `.data/`, local dev), Netlify Blobs (deployed; ASSUMED until deployed).
- No new dependency without asking the sub-conductor. Only L0 runs `npm install`.

## Legs

| id | goal | grade | model | effort | owns (may create or edit) | tests | after | budget |
|---|---|---|---|---|---|---|---|---|
| L0 | Scaffold: package, Vite, router with placeholder pages, functions shim, shared types, typed API client, UI primitives, seed data, typed stubs for core/store/bilt, netlify.toml | easy | Sonnet | high | everything at first; later legs take over their files | `npm test`, `npm run typecheck`, `npm run build` pass; dev server answers | - | 0.8M |
| LB | Bilt spec notes (read-only research): save both specs, answer the sign-in and checkout questions with quoted lines | medium | Opus | high | `docs/bilt/` only | n/a | - | 0.8M |
| L1 | Core domain (donate, match, cap, review states, bag credit), store, functions `campaigns`, `review`, `donate`, `reset-demo` | hard | Fable | high | `netlify/functions/_lib/core/`, `_lib/store/`, `_lib/http.ts`, those 4 function files, `tests/core/`, `tests/api-core/`, `shared/seed.ts` (values only) | unit + function-level tests, negative cases | L0 | 2.5M |
| L2 | Discover, Campaign detail, Donate panel with the 50th-supporter moment, Connect Bilt control, "Groceries that give" card, header badge, Reset demo, design system | medium | Opus | high | `src/pages/Discover*`, `src/pages/Campaign*`, `src/components/`, `src/styles/`, `src/App.tsx`, `src/lib/` | typecheck + build; manual run | L0 | 3M |
| L3 | Bilt adapter: interface, demo stub, staging implementation from the spec behind env vars; functions `bilt-oauth-start`, `bilt-oauth-callback`, `bilt-member`, `bilt-checkout-create`, `bilt-checkout-verify`, `bilt-stub` | hard | Fable | high | `netlify/functions/_lib/bilt/`, those 6 function files, `tests/bilt/`, `.env.example` | adapter + function tests with mocked fetch, negative cases | L0, LB | 2.5M |
| L4 | Create-a-campaign form, Review queue page, sponsor calculator (pure function + page), stub sign-in and stub checkout pages | medium | Opus | high | `src/pages/Start*`, `src/pages/Review*`, `src/pages/Sponsor*`, `src/pages/demo/`, `shared/calculator.ts`, `tests/calculator/` | calculator unit tests; typecheck + build | L0 | 2.5M |
| L5 | Integration: run everything together, fix seams, API end-to-end test over the dev server, browser walk at phone and desktop widths | medium | Opus | high | any file, smallest change that fixes a seam; `tests/e2e/` | all suites + e2e | L1 to L4 | 2.5M |
| L6 | Independent review (fresh context, read-only): money and cap logic, bag credit once, secrets, labels, v6 constraints | medium | Opus | high | none (findings only) | probes in scratch | L5 | 1.5M |
| L7 | Fixes from L6, by owner grade; then re-review of the fix round | by finding | by grade | high | per finding | suites | L6 | 1.5M |
| L8 | Docs: README (env var names only), PORTING.md, run and demo steps | easy | Sonnet | high | `README.md`, `PORTING.md` | n/a | L5 | 0.5M |

Parallel: L0 with LB; then L1, L2, L3, L4 together (disjoint files); then L5; then L6 and L8 together; then L7.

A leg at about 1.5x its budget writes a checkpoint and reports. A leg that turns out harder than its grade is moved up, never down. A model at its usage limit: the leg moves up one level, and the plan says so.

## Contracts (fixed; a leg that needs a change stops and asks)

### Demo session

The browser makes a random id (`crypto.randomUUID()`), keeps it in `localStorage` under `backed.demoSession`, and sends it on every API call as header `x-backed-demo-session`. The server keeps one `DemoState` document per session id (store key `session/<id>`). A missing or malformed id (not 8 to 64 chars of `[A-Za-z0-9-]`) is a 400. A session with no document is seeded on first read. So every device has its own seeded ledger, and "Reset demo" resets only that device.

### Shared types (`shared/types.ts`, written by L0 exactly as below; L1 may extend with optional fields)

```ts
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
export interface Checkout { id: string; campaignId: string; memberId: string; amountCents: number; status: 'pending' | 'paid' | 'failed' | 'cancelled'; credited: boolean; mode: BiltMode; createdAt: string; }
export interface Member { id: string; mode: BiltMode; fieldLabel: string; fieldValue: string; pointsBalance?: number; }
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
```

Four collections: campaigns (sponsor inline), donations, sponsorContributions, checkouts.

### Core (`netlify/functions/_lib/core/index.ts`, L1) : pure functions, no I/O, `now` passed in

```ts
seedState(now: Date): DemoState
publicCampaigns(state): Campaign[]                       // approved + funded
donate(state, { campaignId, memberId, points, idempotencyKey }, now): { state: DemoState; donation: Donation; campaign: Campaign; match: { unlockedCents: number; newSupporter: boolean; supporterNumber: number; budgetExhausted: boolean } }
createCampaign(state, input, member, now): { state; campaign }            // status 'pending'
reviewCampaign(state, { campaignId, decision, note, checklist }, now): { state; campaign }
registerCheckout(state, checkout: Checkout): DemoState
creditBagPurchase(state, { checkoutId }, now): { state; credited: boolean; alreadyCredited: boolean; campaign: Campaign }
class DomainError extends Error { code: string; status: number; fields?: Record<string,string> }
```

### Store (`netlify/functions/_lib/store/index.ts`, L1)

```ts
interface Store { get(key: string): Promise<string | null>; set(key: string, value: string): Promise<void>; delete(key: string): Promise<void>; }
getStore(): Store                                         // picks memory | file | blobs (env BACKED_STORE, else blobs on Netlify, else file)
withState<T>(sessionId: string, fn: (state: DemoState) => Promise<{ state: DemoState; result: T }> | { state: DemoState; result: T }): Promise<T>  // load-or-seed, run, save only when the state changed (a fresh seed is not written until it changes); serialised per session in-process
resetState(sessionId: string): Promise<DemoState>
```

`_lib/http.ts` (L1): `sessionIdFrom(req)`, `json(body, status)`, `errorResponse(err)`, `readJson(req)`, `toPublicMember(member)`.

### Bilt adapter (`netlify/functions/_lib/bilt/adapter.ts`, L3). ONE interface; functions never call Bilt any other way.

```ts
interface BiltAdapter {
  readonly mode: BiltMode;
  readonly label: string;                                  // shown on screen
  beginSignIn(ctx: { origin: string; state: string }): Promise<{ url: string }>;
  completeSignIn(ctx: { origin: string; query: URLSearchParams }): Promise<{ member: Member; serverOnly?: Record<string, unknown> }>;
  createCheckout(ctx: { origin: string; checkoutId: string; campaignId: string; itemName: string; amountCents: number; returnUrl: string; member: Member; serverOnly?: Record<string, unknown> }): Promise<{ presentation: { kind: 'redirect'; url: string } | { kind: 'embedded'; params: Record<string, unknown> }; providerRef?: string }>;
  getCheckoutStatus(ctx: { checkout: Checkout; providerRef?: string; stubStatus?: Checkout['status'] }): Promise<Checkout['status']>;
}
getBiltAdapter(env = process.env): BiltAdapter   // 'stub' unless every staging env var is set AND BILT_MODE=staging
```

- Stub: sign-in URL is the app page `/demo/bilt-signin?state=...`; checkout URL is `/demo/bilt-checkout?checkout=<id>`. Stub member: id `demo-member`, fieldLabel "Points balance (demo)", pointsBalance 12,400.
- Staging: only what the specs define. Anything the specs do not define is NOT implemented: the adapter throws a clear `BILT_NOT_IN_SPEC` error and the docs say what is missing. No endpoint, scope or host from any other source.
- Secrets are read from env at call time, only inside `_lib/bilt/`. Never logged, never returned to the browser.

### HTTP API (all under `/.netlify/functions/`, JSON; errors are `ApiError` with a matching status)

| Function | Method | Body / query | 200 response |
|---|---|---|---|
| `campaigns` | GET | optional `?id=` | `{ campaigns: Campaign[]; mine: Campaign[]; member: PublicMember \| null; bilt: { mode: BiltMode; label: string } }` (`mine` = the member's own not-yet-public campaigns); with `id`: `{ campaign, member, bilt }` |
| `campaigns` | POST | `{ title, category, neighborhood, goalPoints, paysFor, payee, story? }` | 201 `{ campaign }`; 401 `NOT_CONNECTED` without a member; 400 with `fields` |
| `review` | GET | - | `{ queue: Campaign[] }` (pending and changes_requested) |
| `review` | POST | `{ campaignId, decision: 'approve'\|'request_changes'\|'reject', note?, checklist: Record<string, boolean> }` | `{ campaign }`; approve needs all six checklist items true; request_changes needs a note |
| `donate` | POST | `{ campaignId, points, idempotencyKey }` | `{ campaign, donation, match, member }`; 401 without a member |
| `reset-demo` | POST | - | `{ campaigns, member: null }` |
| `bilt-oauth-start` | GET | `?returnTo=/path` | `{ url, mode }` |
| `bilt-oauth-callback` | GET | provider query (`state` is the nonce alone; the session comes from the `signin-state/<nonce>` store entry) | 302 to `returnTo?bilt=connected` or `?bilt=error&reason=` |
| `bilt-member` | GET / DELETE | - | `{ member: PublicMember \| null; bilt: { mode, label } }` |
| `bilt-checkout-create` | POST | `{ campaignId }` | `{ checkoutId, mode, presentation }` |
| `bilt-checkout-verify` | POST | `{ checkoutId }` | `{ status, credited, alreadyCredited, campaign }` |
| `bilt-stub` | POST | `{ action: 'signin' \| 'complete-checkout' \| 'cancel-checkout', state?, checkoutId? }` | `signin` works in both modes and returns `{ url }` = the callback URL to navigate to; `complete-checkout` and `cancel-checkout` return `{ status }` in stub mode only (404 in staging) |

`PublicMember = { id, mode, fieldLabel, fieldValue, pointsBalance? }`. The OAuth callback is a browser navigation and cannot carry the header, so the callback finds the session through a store entry instead. The `state` value sent to the sign-in provider (the stub page or Bilt) is the single-use nonce alone (32 hex characters). It does not contain the session id. `bilt-oauth-start` stores `auth.pendingState = nonce` in the session, and also writes a store entry under the key `signin-state/<nonce>` that holds the session id and an expiry (10 minutes). The callback looks up the session from that entry, deletes the entry (single use), loads the session, and then checks `auth.pendingState` against the nonce.

### Rules the code enforces (v6 keeps six of the older invariants "as simple code checks" without giving their text; these are the ones we check)

1. Only `approved` campaigns accept points.
2. A sponsor match is allocated only for a NEW supporter (first donation by that member to that campaign), exactly once.
3. `matchUsedCents` never exceeds `matchBudgetCents`. Seed: 49 supporters, $147 of $150. The 50th gets $3; the 51st gets $0.
4. A repeated `idempotencyKey` returns the first result and changes nothing.
5. `pointsRaised` never exceeds `goalPoints`; a donation is clamped to what is left; reaching the goal sets `funded`.
6. A bag purchase is credited at most once per checkout, only when the adapter says `paid`. The browser never tells the server a payment is paid.
7. Goal is 1 to 50,000 points; category is one of the three; the campaign ends 30 days after approval.
8. Points are never moved between members and never cashed out. Donations only reduce the member's own shown balance (stub: a demo number).

### UI routes

`/` Discover. `/campaign/:id` detail + donate. `/start` create. `/review` reviewer view. `/sponsor` calculator. `/demo/bilt-signin`, `/demo/bilt-checkout` stub pages.

### Labels (always on screen)

- Header badge: "Demo data" always; plus "Bilt: demo stub, not connected to Bilt" in stub mode, or "Bilt staging, no real charge" in staging mode.
- Stub member shows as "Demo member". Seeded campaigns, organizers and sponsors are marked fictional.
- The words "real donation" never describe a demo payment. Recipients are "campaigns"; matching businesses are "sponsors".

### Seed (six Greenwich Village campaigns, all fictional)

1. **Stock the Christopher Street Pantry for the Holidays** (food). Payee Bleecker Market. 34,300 / 50,000 points, 49 supporters. Sponsor Bleecker Market: $3 per new supporter, $147 of $150 used. Offer: "$12 holiday grocery bag" adds $2. Organizer marked "Vetted".
2. A community fridge refill (food), sponsor match available.
3. A student robotics club competition fee (school).
4. Supplies for a school winter showcase (school), sponsor match available.
5. A winter coat drive (humanitarian), payee a named supply store.
6. Warm meals for a shelter (humanitarian), already `funded`, with one seeded "Funds used" proof line.

### Calculator (`shared/calculator.ts`, L4)

Inputs: match per donor, donor cap, dollars per purchase, average ticket ($12), variable cost ($4), incremental purchases (35). Outputs: total sponsor cost, incremental profit, return on sponsorship, break-even purchases. Defaults must reproduce v6: cost $250, contribution $280, profit $30, 12%, break-even 32. ASSUMED reading (v6 does not give the formula): cost = donor cap x (match per donor + dollars per purchase) = 50 x ($3 + $2). Negative profit shows in red. Labeled "illustrative assumptions".

## Hard limits for every leg

- Work only inside this repo. Edit only the files your leg owns.
- No sign-in anywhere, no deploy, no push, no GitHub repo, no netlify-cli, no global installs, no new dependency without asking.
- No live Bilt calls. Tests use mocks. No real accounts or money.
- No secrets, tokens, personal data, emails or phone numbers in code, fixtures, logs or tests. Name env vars; never read or print an env file.
- Never invent a Bilt endpoint, host, scope or field. Only the two saved specs.
- Browser checks run in a throwaway browser profile on its own port. Never use ports 8912, 9222, 9223 or 45454. Stop every server you start.
- Legs do not commit. The sub-conductor commits by path after review.
- A permission refusal is reported, not worked around.

## Baseline and "green"

New repo: the baseline is L0's suite. Green = `npm run typecheck`, `npm test` and `npm run build` all pass.

## Not in v1

Whop (stretch; not assigned). Everything on v6's cut list. Real payouts, ID checks, proof uploads, updates feed, map, notifications, roles.

## Cannot be finished here (waits for Wally)

- A real Bilt member field and a real staging purchase: need Bilt staging credentials (the team's own Bilt account) and, for sign-in, a member sign-in flow that the specs actually define.
- Deploy on Netlify and the phone test on the deployed site.
- Access to the team repo, to port this in.

## ASSUMED, verify at first deploy

- Netlify Blobs store works from Functions v2 without extra config.
- The functions bundle on Netlify as they run under the local shim.
- `netlify dev` serves the same paths as the shim.

## Addendum 1 (after LB, 12:25 AM): what the specs allow, and the contract changes that follow

Findings (docs/bilt/SPEC-NOTES.md, every line cited):

- **Member sign-in is NOT IN SPEC.** Neither spec defines a member login or any endpoint that returns a member's name, tier, points balance or id. So sign-in is the labeled demo stub in every mode. A real member field needs something Bilt has not published; that is Wally's to get from the Bilt engineers.
- **Checkout is buildable from the Checkout spec (`checkout-sdk.yml`)**: client-credentials token, `POST /partner/checkout/v1/checkout-sessions`, redirect to the Bilt-hosted page `{BILT_CHECKOUT_HOST}/checkout/{sessionId}#launchCode=...`, confirm with the `checkout.session.*` webhook (Ed25519) or a `GET .../checkout-sessions/{sessionId}` read reaching `COMPLETED`. Credentials come only from Bilt onboarding.

Contract changes:

1. `BiltAdapter` sign-in methods run the stub flow in both modes. `Member.mode` is always `'stub'` until Bilt documents a member sign-in. `adapter.mode` describes the checkout.
2. `bilt.label` (server-built, shown as is by the UI): stub = "Bilt: demo stub, not connected to Bilt"; staging = "Bilt Checkout staging, no real charge. Sign-in is a demo stub".
3. `Checkout` gains optional `providerRef?: string` (Bilt `sessionId`) and `stubOutcome?: 'paid' | 'cancelled'`. L3 adds these two fields to `shared/types.ts`; no other leg edits that file. L1 keeps unknown fields when it copies a checkout.
4. Verify flow (`bilt-checkout-verify`, L3): load the checkout, ask the adapter for its status, write that status to the checkout in state, then call `creditBagPurchase`. `creditBagPurchase` (L1) credits only when the stored status is `paid` and `credited` is false.
5. Stub checkout: `bilt-stub` `complete-checkout` / `cancel-checkout` set `stubOutcome`; the stub adapter reports it. This stands in for Bilt's hosted page; the verify endpoint never takes a "paid" claim from the browser.
6. New function `bilt-webhook` (L3, staging only): verifies the Standard Webhooks Ed25519 signature with `BILT_WEBHOOK_PUBLIC_KEY`, 5-minute window, dedupes on `webhook-id`, and records the session outcome under store key `bilt-session/<providerRef>` so a later verify can use it. Without the key configured it answers 404.
7. Staging env vars (names only): `BILT_MODE`, `BILT_TOKEN_URL`, `BILT_API_BASE_URL`, `BILT_CHECKOUT_HOST`, `BILT_CLIENT_ID`, `BILT_CLIENT_SECRET`, `BILT_WEBHOOK_PUBLIC_KEY` (optional; poll is the fallback), `BILT_REDIRECT_BASE_URL` (optional).
8. The launch code goes only into the URL fragment of the redirect, is never stored and never logged.

## Addendum 2 (Sun 12/13, 1:16 AM): real Bilt staging Checkout and Member MCP sign-in

- Decision at 1:16 AM: use real Bilt staging Checkout, plus "Sign in with Bilt" through the Member MCP, instead of stubs only.
- Leg A (staging Checkout, live run): hard, Fable. Leg B (Member MCP sign-in): hard, Fable.
- Leg C (env scripts, run modes): easy, Sonnet. Leg P (polish): easy, Sonnet. Leg D (docs): easy, Sonnet.
- The simulator stays as the labeled fallback, and is still the default (`npm run dev`).
- This supersedes Addendum 1 items 1 and 2 where the Member MCP sign-in is on (`npm run dev:bilt`, port 45454 only).
