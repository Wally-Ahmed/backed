# Bilt layer

Everything Backed does with Bilt goes through one interface, `BiltAdapter`
(`adapter.ts`). Two implementations: the demo stub (default) and a staging
checkout built only from Bilt's published Checkout spec
(`docs/bilt/specs/checkout-sdk.yml`; notes in `docs/bilt/SPEC-NOTES.md`). Each
path, header and field in `staging.ts` and `webhook.ts` has its spec line in a
comment next to it.

Nothing in this folder has been run against real Bilt. No credentials exist yet.

## What is stubbed

- **Member sign-in, in every mode.** Neither Bilt spec defines a member sign-in
  or any endpoint returning a member's name, tier, points balance or id. The
  "Connect" flow goes to the app's own page `/demo/bilt-signin` and signs in a
  fixed demo member (`demo-member`, "Points balance (demo)", 12,400 pts).
  `Member.mode` is always `stub`. The page's button calls `bilt-stub` `signin`,
  which works in both modes. The shown balance is worked out from the session's
  own ledger when the member connects (12,400 minus the points already given in
  this demo session), so disconnecting and connecting again does not give points
  back. Only "Reset demo" restores 12,400.
- **Checkout, in stub mode.** The app's own page `/demo/bilt-checkout` stands in
  for Bilt's hosted page. Its two buttons call `bilt-stub` `complete-checkout`
  and `cancel-checkout`, which record the outcome on the checkout. Those two
  actions answer 404 in staging mode. Crediting still happens only in
  `bilt-checkout-verify`, from what the adapter reports.

## What is real (staging mode only)

- Client-credentials token, cached in memory, re-minted on a 401.
- `POST /partner/checkout/v1/checkout-sessions` with an `Idempotency-Key`, one
  USD `PRODUCT` line item, and `redirectOverrides` (`paymentSuccess`,
  `sessionExpired`, `sessionCancel`) back to the campaign page.
- Redirect to `{BILT_CHECKOUT_HOST}/checkout/{sessionId}#launchCode=...`. The
  launch code is only ever in that URL fragment: not stored, not logged.
- Confirmation: a verified `checkout.session.*` webhook if one was recorded,
  otherwise `GET /partner/checkout/v1/checkout-sessions/{sessionId}`. A purchase
  counts as paid only for `COMPLETED` (or legacy `CAPTURED`) with
  `checkoutPaymentId` set, for our own order id, and (on the read) our amount.
- `bilt-webhook`: Standard Webhooks, Ed25519, 5-minute window, one use per
  `webhook-id`, older events never replace newer ones.

## Switching to staging, once Bilt issues credentials

1. From Bilt onboarding you need (only Bilt can grant these):
   - a staging client id and client secret, with the `checkout.sessions:create`
     scope and the **`hosted`** capability bound to the client;
   - the **`self-contained`** context-provider setup, so we can send our own
     line items and any `integratorCustomerId` works. Without it the create
     call answers `404 CUSTOMER_NOT_FOUND`;
   - (optional) a webhook registration for
     `<site>/.netlify/functions/bilt-webhook` (https only), which returns the
     `whpk_...` verification key;
   - (optional) default success and cancel pages on file.
2. Set the variables (names in `.env.example`). Values go in the Netlify site
   settings, or for local dev are exported in the shell that runs `npm run dev`
   (the dev server does not load a `.env` file into the functions). Never in
   the repo:
   `BILT_MODE=staging`, `BILT_TOKEN_URL`, `BILT_API_BASE_URL`,
   `BILT_CHECKOUT_HOST`, `BILT_CLIENT_ID`, `BILT_CLIENT_SECRET`; optional
   `BILT_WEBHOOK_PUBLIC_KEY`, `BILT_REDIRECT_BASE_URL`.
   The three URLs must be on Bilt's staging hosts exactly as the Checkout spec
   prints them, or staging does not turn on:
   `BILT_TOKEN_URL` on `staging.biltrewards.com`, `BILT_API_BASE_URL` on
   `staging.partnerapi.biltrewards.com`, `BILT_CHECKOUT_HOST` on
   `staging.biltrewards.com`; `https`, no port, no user or password in the URL,
   no trailing dot on the host (upper or lower case does not matter).
3. Redirect URL rule: Bilt accepts a return URL only if it is `https`, or
   `http://localhost` with any port. So open the app on `http://localhost:<port>`
   (not `127.0.0.1`) locally, or set `BILT_REDIRECT_BASE_URL` to the deployed
   https origin. If our URL does not fit, the overrides are left out and Bilt
   sends the customer to the default pages it has on file.
4. Check: `GET /.netlify/functions/bilt-member` shows the label
   "Bilt Checkout staging, no real charge. Sign-in is a demo stub". If it still
   shows the stub label, `biltConfigProblems()` (in `adapter.ts`) lists the
   NAMES of the variables that are missing or unusable (`biltConfigDetails()`
   adds the reason). A URL that is not https, or whose host is not the staging
   host listed in step 2 for that variable (a production host, any other host,
   a port, a trailing dot), is refused and the app stays on the demo stub: the
   screen says "no real charge" only for Bilt's staging hosts.
5. Disconnect and connect again, so the session gets its server-side customer
   id (a member connected while in stub mode gets `409 BILT_RECONNECT_REQUIRED`).
   The Connect button works in staging mode: the sign-in page calls `bilt-stub`
   `signin`, which is allowed in both modes (the gate is `stubEndpointEnabled`
   in `stub.ts`). Then buy the bag with a staging test card from the spec.

## What stays impossible from the specs

- A real member sign-in, and showing a real member field.
- Reading a member's points balance (no such endpoint).
- Knowing how a purchase was funded without the webhook: the session read has
  no points or card split. `allocation.pointsAmount` exists only on the
  `checkout.session.completed` webhook.
- Telling authorization from settlement for a MANUAL-capture merchant: the
  spec says a `completed` event "can leave it AUTHORIZED", and the payment
  webhooks that would tell them apart are "Planned, not yet available".

## ASSUMED, verify on the first staging run

- The token response has `expires_in` (the spec shows only `access_token`).
  Without it we assume 5 minutes; the spec's "15 minutes" is marked unconfirmed.
- The token endpoint's error body is not in the spec; we read nothing from it.
- Bilt has set us up as `self-contained` with the `hosted` capability.
- Our `integratorCustomerId` (a random `backed_<32 hex>` per connection) is
  acceptable without an "account linking" step, which the spec names but never
  defines.
- `redirectOverrides` with a query string already in the URL
  (`?checkout=<id>`) keeps that query when Bilt adds `sessionId`.
- The `whpk_` key decodes to a raw 32-byte Ed25519 public key (a DER
  SubjectPublicKeyInfo is also accepted).
- Real launch codes match the spec's pattern `lc_` + 43 characters, and real
  `webhook-id` and `sessionId` values match the documented forms.
- The merchant config uses automatic capture (see the MANUAL caveat above).
- `fetch` with `redirect: 'error'` is fine: Bilt's endpoints do not redirect.
- Netlify passes the raw request body bytes to a Functions v2 handler unchanged
  (needed for the webhook signature), and Netlify Blobs holds the
  `bilt-session/<sessionId>` and `bilt-webhook/<hash>` keys.
- Two function instances verifying the same checkout at the same moment: the
  once-only credit is guarded per process (the store has no cross-instance
  lock).

## Files

`adapter.ts` interface and selection · `config.ts` env checks (names only) ·
`stub.ts` demo stub · `staging.ts` Checkout staging · `http.ts` the one outbound
request function (injectable for tests) · `webhook.ts` signature check and event
parsing · `errors.ts`, `respond.ts`, `fn.ts`, `util.ts` helpers.

Tests: `tests/bilt/` (mocked fetch only; no network).

## Docs discrepancy to know about

Bilt's two published specs name two different checkout-session paths:

- `/partner/cart/v1/checkout-sessions`, with scopes `cart:sessions:read` and `cart:sessions:write`. This belongs to the Cart spec (`partner-api.yml`), which pays restaurant or point-of-sale checks. Its sessions take no line items.
- `/partner/checkout/v1/checkout-sessions`. This belongs to the Checkout spec (`checkout-sdk.yml`), and it is what this app's purchase uses: `POST /partner/checkout/v1/checkout-sessions`, with no scope sent (Bilt binds it to the client at onboarding).

The two specs also print different staging consumer hosts (`api.staging.biltrewards.com` and `staging.api.biltrewards.com`). Our server never calls that host.

Verify on the first staging run.
