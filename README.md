# Backed

Crowdfunding for your own neighborhood, paid in Bilt Points. Members start small campaigns, and every campaign is reviewed before it goes live.
Neighbors back a campaign with points. Each new supporter unlocks a fixed dollar match from a local sponsor, up to a cap.
This is a hackathon demo. Everything on screen is seeded demo data: fictional campaigns, organizers and sponsors.

## Demo flow

1. Discover: open the home page and look at the six seeded campaigns.
2. Connect Bilt: choose "Start a campaign". It asks you to connect first. By default the connection is a labeled demo stub. In run mode 3 it is the live Member MCP sign-in.
3. Start a campaign: fill in the form. A goal over 50,000 points is blocked. A valid campaign shows "Pending review".
4. Reviewer view: open your campaign, tick the six checks, and Approve. It now appears on Discover.
5. Open "Stock the Christopher Street Pantry for the Holidays". It shows 34,300 of 50,000 points, 49 supporters, and $147 of $150 match used.
6. Give 100 points. You become the 50th supporter. The sponsor match unlocks $3, so it reads $150 of $150.
7. Buy the $12 holiday grocery bag. By default this is the stub checkout. In run mode 2 it is Bilt Checkout staging. The campaign gets +$2 from the sponsor, added once.
8. Sponsor view: use the calculator ($250 cost, $30 profit, 12%, break-even 32). Raise the match until the result turns red.
9. Reset demo: the button in the header restores the seeded data for this browser.

Donated points and the campaign ledger are simulated. Points are never moved, cashed out or transferred, and the demo purchase gives nothing back, like a donation. Each browser gets its own seeded ledger, kept server-side under a random demo session id. "Reset demo" only resets that browser.

## Run and test

```
npm install
npm test
npm run typecheck
npm run build
```

Three ways to run the app. Pick one:

1. `npm run dev`, then http://localhost:5273. The simulator. Everything is a labeled demo stub. This is the fallback that always works, and it needs no credentials.
2. `npm run dev:staging` (same as `BILT_MODE=staging npm run dev`), then http://localhost:5273. Real Bilt Checkout on staging, no real charge. It needs the Bilt staging credentials in `.env`. Sign-in is still the demo stub.
3. `npm run dev:bilt`, then http://localhost:45454. "Sign in with Bilt" through the live Bilt Member MCP (production, read-only). Checkout stays the stub. `npm run dev:bilt:staging` runs 2 and 3 at once on port 45454.

Staging credentials go in a git-ignored `.env`. Set them without printing them: `pbpaste | npm run env:set -- NAME`. `npm run env:check` shows names only. Restart the dev server after changing `.env`.

- Netlify Functions run locally through a small Vite plugin (`dev/functions-shim.ts`).
- `netlify dev` has not been tried (netlify-cli is not installed).
- Locally the store is a folder of JSON files (`.data/`, git-ignored).
- Open the app on `http://localhost:<port>`, not `127.0.0.1`. Bilt's staging redirect rule accepts `localhost` only.

### Real Bilt staging checkout (run mode 2)

- Verified live against Bilt staging: the client-credentials token, creating a checkout session with our own $12 holiday grocery bag line item, and reading the session status back.
- Verified once (Sun 12/13, about 2:55 AM, `npm run dev:bilt:staging` on `http://localhost:45454`): a real purchase through Bilt Checkout on staging, end to end. The hosted page sits behind a "Protected Page" password wall that Bilt's docs do not mention. A person unlocked it with the shared event password an organizer posted in the hackathon Discord (#bilt-track). The page asked for a phone number and "Continue as guest" was chosen. The total was $12.00, paid with the staging test Visa from the Checkout spec. The app then showed "+$2 sponsor contribution added", and after a reload it showed "Plus $2 from grocery purchases" with nothing added twice. The server confirmed it by reading the checkout session (the poll path). The stored session shows one staging checkout, status paid, credited once, 1,200 cents, and one $2 sponsor contribution. No webhook was received, as expected on the shared credentials.
- The card fields are in an iframe that drops characters when they are typed fast. Enter the number key by key. Paste and fast input can fail.
- Not verified: Netlify, webhooks, a points-funded purchase, and a member (non-guest) checkout.
- Pay with Bilt's staging test card from the Checkout spec.
- The launch code in the redirect is single use and lasts 5 minutes. Unlock the page first, then buy.

### Sign in with Bilt (run mode 3)

- Verified once with a real account (Sun 12/13, about 2:45 AM): consent screen, Allow, back in the app signed in, with an offers count as the live field. It runs against production with a real Bilt account. Details in `STATUS.md`.
- It works only on `http://localhost:45454` (or `http://127.0.0.1:45454`), because those are the only redirect URIs Bilt allows for the hackathon client. It cannot work on a deployed site.
- It never stores the access token. It calls only read-only tools, and never a tool that changes the member's account. A tool is picked automatically only if Bilt's own annotations say it is read-only, it is not on the deny list, and it needs no arguments. If Bilt's tools carry no annotations, the sign-in shows the offers count or a plain "signed in" field.
- A member signed in with a real Bilt account has no stored points balance here. Giving is simulated and labeled that way: the button reads "Give 100 points (simulated)", and the confirmation says "Signed in with your real Bilt account. This demo's ledger is simulated: no points leave your Bilt account."
- Details: `netlify/functions/_lib/bilt/README.md`, section "Member MCP sign-in".

## Layout

- `src/`: the React app (pages, components, API client, styles).
- `shared/`: types, seed data and the sponsor calculator, used by the app and the functions.
- `netlify/functions/`: the HTTP API, one file per function (see below).
- `netlify/functions/_lib/`: server code: `core/` (donations, match, review, bag credit), `store/` (memory, file, Netlify Blobs), `bilt/` (the Bilt adapter), `http.ts`.
- `dev/`: the local functions shim for Vite.
- `docs/`: Bilt spec notes (`docs/bilt/`) and `docs/team-repo-notes.md`.
- `tests/`: unit and function-level tests (core, API, Bilt adapter, calculator).

Functions:

- `campaigns`: list campaigns, and create one.
- `review`: the review queue, and approve / request changes / reject.
- `donate`: give points to a campaign.
- `reset-demo`: restore the seeded data for one demo session.
- `bilt-oauth-start`, `bilt-oauth-callback`, `bilt-member`: connect, disconnect, and read the demo member.
- `bilt-checkout-create`, `bilt-checkout-verify`: start and confirm the bag purchase.
- `bilt-stub`: the demo stub's sign-in and checkout actions. The sign-in action works in both modes. The checkout actions (complete, cancel) work in stub mode only and answer 404 in staging mode.
- `bilt-webhook`: receives Bilt checkout webhooks (staging only, off by default). On the shared hackathon credentials we expect no webhooks, so the app polls the session instead.

## Environment variables

Names only. See `.env.example`. None are needed for the simulator. Never read or paste values into the repo.

- `BILT_MODE`: set to `staging` to turn on the staging checkout. Anything else means the stub.
- `BILT_TOKEN_URL`: Bilt's staging token endpoint (public URL in `.env.example`).
- `BILT_API_BASE_URL`: Bilt's staging partner API base (public URL in `.env.example`).
- `BILT_CHECKOUT_HOST`: origin of Bilt's hosted checkout page (public URL in `.env.example`).
- `BILT_CLIENT_ID`: staging client id, issued by Bilt at onboarding. Server only.
- `BILT_CLIENT_SECRET`: staging client secret, issued by Bilt at onboarding. Server only.
- `BILT_WEBHOOK_PUBLIC_KEY`: optional webhook verification key from Bilt.
- `BILT_REDIRECT_BASE_URL`: optional https origin for Bilt's return redirects.
- `BILT_MEMBER_SIGNIN`: set to `mcp` to turn on the live Member MCP sign-in. `npm run dev:bilt` sets it and the port.
- `BILT_MCP_MEMBER_TOOL`, `BILT_MCP_DEBUG`, `BILT_MCP_SCOPE`, `BILT_MCP_RESOURCE`: optional Member MCP settings. See `.env.example`.
- `BILT_INTEGRATOR_CUSTOMER_ID`: optional customer id Bilt already knows. Normally unset: each demo session makes its own random guest id.
- `WHOP_API_KEY`: server-only Whop API key. Unset = the Backed Partners gate is off and the calculator is open. See docs/WHOP.md.
- `WHOP_PRODUCT_ID`: optional; the product the access check runs against. Default `prod_2PCORG3flyaME` (Backed Partners).
- `WHOP_PLAN_ID`: optional; the $29/mo plan. Default `plan_tD1dEZgxhF9bG`, so the checkout link is `https://whop.com/checkout/plan_tD1dEZgxhF9bG`.
- `WHOP_CHECKOUT_URL`, `WHOP_API_BASE_URL`: optional overrides (https on whop.com only).
- `BACKED_STORE`: optional store override: `memory`, `file` or `blobs`.
- `BACKED_DATA_DIR`: optional folder for the `file` store.

## Whop: Backed Partners (sponsor gate)

The Sponsor view is gated by one server-side Whop access check (`netlify/functions/whop-access.ts`,
`GET https://api.whop.com/api/v1/users/{user}/access/{WHOP_PRODUCT_ID}` with the API key). A non-member sees a
"Backed Partners, $29/mo" card with the Whop checkout link and a "Check my membership" box; a member sees the calculator.

- No key: the gate is off and the calculator shows as before (a small "Whop gate off (no key)" note in dev only).
- Whop error, timeout or a bad key: the calculator stays open. A Whop problem never locks the page.
- Demo: open `/sponsor?whop=demo` with no key set. The upsell is labeled "Whop sandbox/demo" and "Simulate membership"
  unlocks the calculator through the same function (`?demo=member`). The server ignores `demo` once a key is set.

Details, what was verified and what is not: docs/WHOP.md.

## What is verified, mocked, stubbed, assumed

Verified live (Sun 12/13, about 1:40 AM, against Bilt staging):

- Client-credentials token.
- Create a checkout session with our own $12 line item and a random guest customer id.
- Read the session status back. It shows `OPEN` and unpaid.
- Pay through the hosted staging page, return to the app, and get the +$2 credit once (Sun 12/13, about 2:55 AM, guest checkout, test card). Confirmed by reading the session, which showed it paid.

Built here and tested with unit tests (mocked network, no Bilt call):

- Donation, match, cap and review rules.
- Per-session ledger, idempotent donations, bag credit at most once per checkout.
- The Member MCP sign-in (run mode 3). One real sign-in has been done; see above.
- Webhook signature check.

Stubbed (labeled demo data in the app):

- Sign-in, by default.
- Checkout, by default: an in-app stand-in page. A demo payment is never a real payment.
- Sponsors, campaigns, organizers, the campaign ledger and donated points: fictional, simulated per browser.

ASSUMED (not verified):

- Webhooks from Bilt (none were received on the shared credentials).
- A points-funded purchase and a member (non-guest) checkout.
- The Member MCP: that Bilt accepts our scope and `resource` values, that a read-only member tool exists, and what it returns.
- Netlify Blobs as the deployed store, function bundling, and the public origin in redirects.
- `netlify dev`.

## Labels the app always shows

- "Demo data" badge in the header.
- The Bilt label: "Bilt: demo stub, not connected to Bilt" by default, or "Bilt Checkout staging, no real charge. Sign-in is a demo stub" in staging mode. A live Member MCP sign-in shows its own "(live)" field label.
- Points are never cashed out and never moved between members.

See `PORTING.md` for deploying. See `docs/WRITEUP-NOTES.md` and `docs/DEMO-SCRIPT.md` for the submission.
