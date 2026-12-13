# Backed

Crowdfunding for your own neighborhood, paid in Bilt Points. Members start small campaigns, and every campaign is reviewed before it goes live.
Neighbors back a campaign with points. Each new supporter unlocks a fixed dollar match from a local sponsor, up to a cap.
This is a hackathon demo. Everything on screen is seeded demo data: fictional campaigns, organizers and sponsors.

## Demo flow

1. Discover: open the home page and look at the six seeded campaigns.
2. Connect Bilt: choose "Start a campaign". It asks you to connect first. The connection is a labeled demo stub.
3. Start a campaign: fill in the form. A goal over 50,000 points is blocked. A valid campaign shows "Pending review".
4. Reviewer view: open your campaign, tick the six checks, and Approve. It now appears on Discover.
5. Open "Stock the Christopher Street Pantry for the Holidays". It shows 34,300 of 50,000 points, 49 supporters, and $147 of $150 match used.
6. Give 100 points. You become the 50th supporter. The sponsor match unlocks $3, so it reads $150 of $150.
7. Buy the $12 holiday grocery bag through the stub checkout. The campaign gets +$2 from the sponsor, added once.
8. Sponsor view: use the calculator ($250 cost, $30 profit, 12%, break-even 32). Raise the match until the result turns red.
9. Reset demo: the button in the header restores the seeded data for this browser.

Each browser gets its own seeded ledger, kept server-side under a random demo session id. "Reset demo" only resets that browser.

## Run and test

```
npm install
npm run dev        # http://localhost:5273
npm test
npm run typecheck
npm run build
```

- Netlify Functions run locally through a small Vite plugin (`dev/functions-shim.ts`).
- `netlify dev` has not been tried (netlify-cli is not installed).
- Locally the store is a folder of JSON files (`.data/`, git-ignored).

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
- `bilt-stub`: the demo stub's sign-in and checkout actions (stub mode only).
- `bilt-webhook`: receives Bilt checkout webhooks (staging only, off by default).

## Environment variables

Names only. See `.env.example`. None are needed for the stub demo.

- `BILT_MODE`: set to `staging` to turn on the staging checkout. Anything else means the stub.
- `BILT_TOKEN_URL`: Bilt's staging token endpoint (public URL in `.env.example`).
- `BILT_API_BASE_URL`: Bilt's staging partner API base (public URL in `.env.example`).
- `BILT_CHECKOUT_HOST`: origin of Bilt's hosted checkout page (public URL in `.env.example`).
- `BILT_CLIENT_ID`: staging client id, issued by Bilt at onboarding. Server only.
- `BILT_CLIENT_SECRET`: staging client secret, issued by Bilt at onboarding. Server only.
- `BILT_WEBHOOK_PUBLIC_KEY`: optional webhook verification key from Bilt.
- `BILT_REDIRECT_BASE_URL`: optional https origin for Bilt's return redirects.
- `BACKED_STORE`: optional store override: `memory`, `file` or `blobs`.
- `BACKED_DATA_DIR`: optional folder for the `file` store.

## What is real, stubbed, assumed

Real (built and tested here):

- Donation, match, cap and review rules, with unit tests.
- Per-session ledger, idempotent donations, bag credit at most once per checkout.
- Staging checkout code written only from Bilt's published Checkout spec, tested with mocks.

Stubbed:

- Bilt sign-in, in every mode. Bilt's published specs define no member sign-in and no endpoint that returns a member field.
- Bilt checkout, by default: an in-app stand-in page. A demo payment is never a real payment.
- Sponsors, campaigns, organizers and balances: fictional demo data.

Assumed (not verified):

- The staging checkout against Bilt: never run, no credentials exist yet.
- Netlify Blobs as the deployed store, function bundling, and the public origin in redirects.
- `netlify dev`.

## Labels the app always shows

- "Demo data" badge in the header.
- The Bilt label: "Bilt: demo stub, not connected to Bilt" by default, or "Bilt Checkout staging, no real charge. Sign-in is a demo stub" in staging mode.
- Points are never cashed out and never moved between members.

See `PORTING.md` for deploying.
