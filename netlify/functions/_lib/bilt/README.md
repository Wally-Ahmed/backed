# Bilt layer

Everything Backed does with Bilt goes through one interface, `BiltAdapter`
(`adapter.ts`). Two implementations: the demo stub (default) and a staging
checkout built only from Bilt's published Checkout spec
(`docs/bilt/specs/checkout-sdk.yml`; notes in `docs/bilt/SPEC-NOTES.md`). Each
path, header and field in `staging.ts` and `webhook.ts` has its spec line in a
comment next to it.

The staging checkout has been run against real Bilt staging once (Sunday
12/13/2026, about 1:40 AM ET) with the hackathon's shared staging credentials:
the token, the session create and the session read work. A real purchase then
worked end to end on staging (Sunday 12/13/2026, about 2:55 AM ET, guest
checkout, test card), once a person had typed the page password on Bilt's
hosted page (see "Verified on the first staging run" and "Blocked" below).

## What is stubbed

- **Member sign-in, in every mode except the live Member MCP run.** Neither
  Bilt spec defines a member sign-in or any endpoint returning a member's name,
  tier, points balance or id. (The live sign-in is a separate path, see "Member
  MCP sign-in" below. It runs only with `npm run dev:bilt` on port 45454.) The
  "Connect" flow goes to the app's own page `/demo/bilt-signin` and signs in a
  fixed demo member (`demo-member`, "Points balance (demo)", 12,400 pts).
  `Member.mode` is `stub` on this path. The page's button calls `bilt-stub` `signin`,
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
- **Guest checkout, no sign-in dependency.** The first staging checkout of a
  demo session makes one opaque customer id, `backed_guest_<32 random hex>`,
  keeps it under `state.auth.serverOnly.checkoutCustomerId` (other keys there
  are kept) and later checkouts reuse it. It is sent as `integratorCustomerId`.
  It does not come from sign-in; if it is ever missing (for example after
  "Reset demo"), the next checkout makes a new one. If
  `BILT_INTEGRATOR_CUSTOMER_ID` is set, that value is sent instead and
  nothing is made. A member (stub or live) must still be connected to buy.
- **Our own ids, because every hackathon team shares these credentials.**
  `orderId` is `backed-<checkoutId>` and the `Idempotency-Key` is
  `backed-checkout-<checkoutId>`. The create answer, the session read and a
  webhook record count only when they echo that `orderId`. After any error
  from create nothing is registered, and the next attempt gets a fresh
  checkout id, so a fresh order id and key.
- Redirect to `{BILT_CHECKOUT_HOST}/checkout/{sessionId}#launchCode=...`. The
  launch code is only ever in that URL fragment: not stored, not logged.
- Confirmation: a verified `checkout.session.*` webhook if one was recorded,
  otherwise `GET /partner/checkout/v1/checkout-sessions/{sessionId}`. A purchase
  counts as paid only for `COMPLETED` (or legacy `CAPTURED`) with
  `checkoutPaymentId` set, for our own order id, and (on the read) our amount.
- `bilt-webhook`: Standard Webhooks, Ed25519, 5-minute window, one use per
  `webhook-id`, older events never replace newer ones. On credentials shared
  by every team we expect no webhooks, so the session read is the path in use.

## Switching to staging

1. Three variables turn it on (names in `.env.example`): `BILT_MODE=staging`,
   `BILT_CLIENT_ID`, `BILT_CLIENT_SECRET`. Use the client id and secret from
   the "Bilt Checkout setup" table of the track guide, not the MCP client id
   (`hackathon-connector` answers `401 invalid_client` on the token call).
   Locally: `pbpaste | npm run env:set -- BILT_CLIENT_ID` (and the same for the
   secret), then `printf staging | npm run env:set -- BILT_MODE`; the dev
   server loads the git-ignored `.env` at start, so restart it. `npm run
   env:check` shows names only and says "Bilt mode: staging". On Netlify the
   values go in the site settings. Never in the repo.
2. The three URLs default to Bilt's public staging URLs from the Checkout
   spec (token `https://staging.biltrewards.com/realms/enterprise-partner/protocol/openid-connect/token`,
   API `https://staging.partnerapi.biltrewards.com`, hosted page
   `https://staging.biltrewards.com`). `BILT_TOKEN_URL`, `BILT_API_BASE_URL`
   and `BILT_CHECKOUT_HOST` are optional overrides; a value that is set must be
   on that same staging host (`https`, no port, no user or password, no
   trailing dot) or staging does not turn on and the app stays on the demo
   stub. Other optional variables: `BILT_INTEGRATOR_CUSTOMER_ID` (a customer id
   Bilt already knows; a set but unusable value also keeps the stub),
   `BILT_WEBHOOK_PUBLIC_KEY`, `BILT_REDIRECT_BASE_URL`.
3. Redirect URL rule: Bilt accepts a return URL only if it is `https`, or
   `http://localhost` with any port. So open the app on `http://localhost:<port>`
   (not `127.0.0.1`) locally, or set `BILT_REDIRECT_BASE_URL` to the deployed
   https origin. If our URL does not fit, the overrides are left out and Bilt
   sends the customer to the default pages it has on file, which on a merchant
   shared by every team are not ours.
4. Check: `GET /.netlify/functions/bilt-member` shows the label
   "Bilt Checkout staging, no real charge. Sign-in is a demo stub". If it still
   shows the stub label, `npm run env:check` (or `biltConfigProblems()` in
   `adapter.ts`) lists the NAMES of the variables that are missing or unusable
   and why. The screen says "no real charge" only for Bilt's staging hosts.
5. Connect a member (no reconnect is needed after switching modes), then buy
   the bag with a staging test card from the spec.

## Verified on the first staging run (Sunday 12/13/2026, about 1:40 AM ET)

Seen through this code with the shared hackathon credentials. No secret, id or
code is recorded here.

- **Token.** `200` with `access_token`, `expires_in` = 900 (15 minutes, the
  value the spec marks unconfirmed), `refresh_expires_in` = 0, `token_type` =
  `Bearer`, `not-before-policy`, `scope`. No scope or audience was sent. A
  wrong client id answers `401` with a JSON body whose `error` is
  `invalid_client`.
- **Create.** `200` with `data` = `sessionId` (a UUID), `mode` `hosted`,
  `status` `OPEN`, `orderId` (ours, echoed unchanged), `amounts`
  `{ subtotalCents: 1200, currency: "USD" }`, `launchCode` (fits the spec
  pattern, `lc_` + 43), `launchCodeExpiresAt` (5 minutes ahead), `expiresAt`
  (30 minutes ahead). No checkout URL in the answer, as the spec says.
- **Guest setup.** A random `backed_guest_...` customer id that Bilt had never
  seen was accepted together with our own inline line item and title: no
  `CUSTOMER_NOT_FOUND`, no catalog or capability error, no account linking.
- **Redirect overrides.** `http://localhost:<port>/campaign/<id>?checkout=<id>`
  was accepted at create time for all three pages.
- **Read.** `GET .../checkout-sessions/{sessionId}` answers `200` with the
  same fields minus the launch code: `OPEN`, our `orderId`, the amounts,
  `expiresAt`, and no `checkoutPaymentId` while unpaid. Our verify reports
  `pending` and credits nothing.
- **Redirect.** The app sent the browser to
  `https://staging.biltrewards.com/checkout/<id>#launchCode=...`.

## Verified purchase (Sunday 12/13/2026, about 2:55 AM ET)

Run with `npm run dev:bilt:staging` on `http://localhost:45454`. No secret, id
or code is recorded here.

- "Buy the bag, $12" opened the hosted page. After the password wall was
  unlocked, the page asked for a phone number and "Continue as guest" was
  chosen. The total was $12.00. The spec's test Visa was used, so no real
  money moved.
- The card fields are in an iframe that drops characters when they are typed
  fast. Enter the number key by key. This matters for automated tests, and for
  password managers or paste.
- Back in the app: "+$2 sponsor contribution added". After a reload the
  campaign shows "Plus $2 from grocery purchases" and nothing was added twice.
- Confirmed by our server reading the checkout session (the poll path). The
  stored demo session shows one staging checkout, status paid, credited once,
  1,200 cents, and one $2 sponsor contribution tied to it. No webhook was
  received, as expected on the shared credentials. The dev server log prints
  no checkout lines, so the confirmation comes from the stored session.
- The purchase was made in a browser session that was also signed in through
  the Member MCP. The checkout itself was a guest checkout.

## Blocked: the hosted staging page asks for a password

`https://staging.biltrewards.com/checkout/<id>` answered `401` with Vercel's
"Protected Page" (a password field and "Log In with Vercel") before any Bilt
page loaded. Seen from one machine on one network: in a headless Chrome
following our redirect, and on two plain page requests with made-up ids. The
token URL on the same host is not behind the wall; only the checkout page is.
Another network or a browser already signed in to Bilt's Vercel team may be
let through; that was not tested. The track guide and the Checkout spec do not
mention a password.

The wall is still real and undocumented. The shared event password came from
an organizer's post in the hackathon Discord (#bilt-track), not from the guide.
A person unlocked the page with it at about 2:55 AM and the purchase above
went through. Without that password, nothing after the wall can be reached.

With the password: the launch code is single-use and lasts 5
minutes, so unlock first and buy second. In the browser that will pay, with
the app open on `http://localhost:<port>`, press "Buy the bag" once to reach
the wall and enter the password there. If Bilt's page then loads, pay. If it
shows an error instead (the launch code may be spent), go back to the app and
press "Buy the bag" again: each press makes a fresh session and launch code.

## What stays impossible from the specs

- A real member sign-in, and showing a real member field.
- Reading a member's points balance (no such endpoint).
- Knowing how a purchase was funded without the webhook: the session read has
  no points or card split. `allocation.pointsAmount` exists only on the
  `checkout.session.completed` webhook.
- Telling authorization from settlement for a MANUAL-capture merchant: the
  spec says a `completed` event "can leave it AUTHORIZED", and the payment
  webhooks that would tell them apart are "Planned, not yet available".

## Still ASSUMED (not seen on the first staging run)

- Settled by the 2:55 AM purchase: a guest can pay with the spec's test Visa,
  the app picked up the purchase after the return, and our verify counted the
  session as paid and credited once. The exact return URL and the raw
  `COMPLETED` and `checkoutPaymentId` values were not logged, because the dev
  server prints no checkout lines.
- Not verified: webhooks, a points-funded purchase, a member (non-guest)
  checkout, and anything on Netlify.
- The page consumes the launch code and a replay of the create call then
  returns no launch code (`BILT_LAUNCH_UNAVAILABLE`).
- The statuses `CANCELLED`, `EXPIRED`, `FAILED`, `REVERSED` appear on the read
  as the spec lists them.
- The error envelope `{ error: { code, message, retry, requestId } }` on the
  partner API (no partner-API error was returned on the run).
- The `whpk_` key decodes to a raw 32-byte Ed25519 public key (a DER
  SubjectPublicKeyInfo is also accepted), real `webhook-id` values match the
  documented form, and no webhook reaches us on shared credentials.
- The merchant config uses automatic capture (see the MANUAL caveat above).
- `fetch` with `redirect: 'error'` is fine: the token and API endpoints did
  not redirect on the run.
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

Verified on the first staging run: the Checkout path, with no scope sent, is the one that works with the hackathon credentials.

## Member MCP sign-in (real "Sign in with Bilt", local only)

Code: `mcp/`. Sources: Bilt's hackathon guide (`docs/bilt-track-guide-redacted.md`,
"Bilt MCP setup") for every host, the client id, both endpoints and the redirect
URIs; `docs/bilt/MCP-NOTES.md` for the scope, the resource and the transport.
It has been run against Bilt once (Sun 12/13, about 2:45 AM, see `STATUS.md`): a
person signs in and approves in their own browser. **It runs against production with a real account.**

**When it is on.** Only when `BILT_MEMBER_SIGNIN=mcp` AND the request's origin is
exactly `http://localhost:45454` or `http://127.0.0.1:45454` (the guide's two
redirect origins). `getSignInProvider(env, origin)` then returns the live
provider; in every other case (any other port, any https origin, a deployed
site, the variable unset) it returns the demo stub, unchanged. `npm run dev:bilt`
starts the dev server that way. The checkout adapter is chosen separately and is
not affected.

**Flow.** `bilt-oauth-start` returns Bilt's authorization URL (guide endpoint,
client `hackathon-connector`, public client, no secret, `response_type=code`,
PKCE S256, `redirect_uri=<origin>/callback`, `scope`, `resource`, and our usual
`state` = the single-use nonce alone, 32 hex characters). The `state` never
contains the demo session id. `bilt-oauth-start` keeps `auth.pendingState =
nonce` in the session and also writes a store entry under the key
`signin-state/<nonce>` that holds the session id and an expiry (10 minutes).
Bilt redirects to `/callback`, which the dev shim and `netlify.toml` route to
`bilt-oauth-callback`. The callback is a browser navigation with no session
header, so it looks up the session from the `signin-state/<nonce>` entry,
deletes that entry (single use), and then checks `auth.pendingState` against
the nonce. It maps an `error` to a fixed reason, checks `iss` when present,
exchanges the code at the guide's token endpoint, reads one field, stores the
member and redirects to the page the person came from.

**Least privilege.** The only scope Bilt offers can also book, cancel and freeze
a card, so the code limits itself:
- The access token exists only in local variables during the callback. It is
  never stored (not in the session document, not on disk, not in a module map),
  never logged, never sent to the browser. A refresh token is not even read.
  There is no refresh flow: signing in again is the refresh. Nothing revokes
  the token (the guide names no revocation endpoint); it expires on its own
  (guide: 15 minutes).
- The PKCE verifier is in process memory only (`pkce.ts`), keyed by the nonce,
  10 minutes, single use.
- Requests go to two URLs only, the guide's token endpoint and the guide's MCP
  endpoint (`transport.ts` refuses any other), with `redirect: 'error'`.
- At most 4 `tools/list` + `tools/call` requests per sign-in, no retries
  (guide limit: 60 a minute). Tools are always called with no arguments.
- **Hard deny, whatever is configured** (`select.ts`): `make_reservation`,
  `cancel_dining_reservation`, `book_fitness_class`,
  `cancel_fitness_classes_booking`, `freeze_bilt_card`, `unfreeze_bilt_card`;
  any tool whose name contains make, cancel, book, freeze, unfreeze, pay,
  transfer, redeem, purchase, create, update, delete, set, send, add or remove;
  any tool whose annotations say `readOnlyHint: false` or `destructiveHint:
  true`. The MCP client refuses a denied name again at the last step.
- A tool is picked automatically only when ALL of these hold: its annotations
  say `readOnlyHint: true`; it passes the hard deny list above (name, word and
  annotation checks); it takes no required arguments; and it matches one of the
  pick rules (a name or description that clearly means a points balance,
  rewards balance, status tier or member profile). A read verb such as `get_`
  or `list_` at the start of the name is not enough on its own.
- Scope of that rule: the operator-configured tool (`BILT_MCP_MEMBER_TOOL`) and
  the documented `get_offers` fallback are gated by the hard deny list only
  (plus the no-required-arguments check). They do not need `readOnlyHint`.
- Consequence: if Bilt's tools carry no annotations, nothing is picked
  automatically, and the sign-in falls through to the later steps below. It
  shows the offers count, or a plain "signed in" field.

**Which field is shown** (first that works; a failure falls through):
1. One member tool over MCP: `BILT_MCP_MEMBER_TOOL` if set (must be listed,
   take no required arguments and not be denied), else the automatic pick
   (which needs `readOnlyHint: true`, see above).
   Shown as "Bilt points balance (live, read-only)", else "Status tier (live)",
   else "First name (live)".
2. `given_name` from the id token or a JWT access token, decoded without a
   signature check (it came straight from the token endpoint over TLS and is
   only shown back to the person). "First name (live)".
3. `get_offers` with no arguments, if its schema allows: "Offers for you (live)"
   with the number of offers.
4. Nothing: the sign-in still counts. "Bilt account: Signed in", and the page
   says "Signed in with Bilt. The Member MCP returned no profile field."

The member is `{ id: 'bilt-member', mode: 'live', fieldLabel, fieldValue }` and
has **no `pointsBalance`**: this demo's ledger is simulated, so giving points as
a live member moves nothing at Bilt and checks no balance. A live member has no
stored points balance, so gifts are labeled as simulated instead of capped. The
give button reads "Give 100 points (simulated)", the confirmation after giving
shows the note "Signed in with your real Bilt account. This demo's ledger is
simulated: no points leave your Bilt account.", and the impact line reads "100
points (simulated) toward ...". Which step produced
the field, as fixed codes, is kept server-side under
`state.auth.serverOnly.memberSignIn` and printed in one console line.

**Callback failure reasons** (the only words that reach the redirect):
`access_denied`, `invalid_scope`, `invalid_target`, `invalid_request`,
`client_rejected`, `provider_unavailable`, `provider_error`, `issuer_mismatch`,
`signin_expired` (no verifier: more than 10 minutes, the dev server restarted,
or the callback came back on the other origin), `code_rejected`, `token_failed`.

**Diagnostics.** With `BILT_MCP_DEBUG=1` each live sign-in (also a failed one)
writes `mcp-diagnostics.json` into the data directory (`BACKED_DATA_DIR`, else
`.data/`, git-ignored) and prints one line saying so. It holds names, types and
fixed codes only: the protocol version, each tool's name, description,
input-schema property names, required list and why it was or was not eligible,
the chosen tool and rule, the key names and value types of its result to depth
3, the field names of the token response, the claim names of any JWT. No
values, no tokens, no ids (id-like key names are masked).

**Variables** (names in `.env.example`): `BILT_MEMBER_SIGNIN`,
`BILT_MCP_MEMBER_TOOL`, `BILT_MCP_DEBUG`, `BILT_MCP_SCOPE`, `BILT_MCP_RESOURCE`
(the last two only if Bilt staff say the defaults are wrong; `none` leaves the
parameter out; the resource override never changes where requests go).

**After the first real sign-in.** That run got through the authorize request, the
callback, the token exchange, the MCP handshake, `tools/list`, one picked tool
(answered with a declined result) and `get_offers` (gave the count). So the first
four items below held, at least one of Bilt's tools carries `readOnlyHint: true`,
and the tokens carried no `given_name`. What was assumed beforehand:
- Client `hackathon-connector` accepts `scope=member:account:manage` (the
  authorization server's own metadata does not list that scope) and the
  `resource` parameter, on the authorize request and on the token request.
- Bilt redirects back to `/callback` with `code` and `state`; if it adds `iss`,
  it is `https://www.bilt.com/realms/BILT`.
- The token endpoint takes a public client (`client_id` in the body) and
  answers JSON with `access_token` and `token_type: Bearer`.
- The MCP server speaks protocol `2025-06-18` or answers with another dated
  version, replies as JSON or as an event stream, and its tool list fits in two
  pages and 2 MB.
- A points, tier or profile tool exists that takes no required arguments,
  carries `readOnlyHint: true`, contains no denied word, and returns a key the
  extractor knows (`pointsBalance`, `points.balance`, `tier`, ...). If not, the
  field comes from steps 2 to 4 and the diagnostics say which name to put in
  `BILT_MCP_MEMBER_TOOL`. Whether Bilt's tools carry annotations at all is
  unknown.
- Whether any token is a JWT carrying `given_name` (without the `openid`
  scope there may be no id token).
- `get_offers` takes no required arguments and returns a list that can be counted.
- The dev server keeps the PKCE verifier in memory between "start" and the
  callback (checked locally through the shim, not with a real code), and
  answers on `http://localhost:45454` (use `localhost`, not `127.0.0.1`,
  unless the server is started with a host that listens on IPv4).

**Files:** `constants.ts` guide values · `provider.ts` selection and the live
flow · `oauth.ts` authorize URL and code exchange · `pkce.ts` verifier memory ·
`transport.ts` the one outbound request function · `client.ts` MCP over
Streamable HTTP · `select.ts` hard deny and tool pick · `extract.ts` field
extraction and shapes · `diagnostics.ts`. Tests: `tests/bilt/mcp/` (mocked
fetch only).
