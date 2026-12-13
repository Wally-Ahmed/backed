# Bilt spec notes (staging integration, spec-only)

Sources, downloaded 2026-12-13 with a plain GET into `docs/bilt/specs/`:
- `PA` = `specs/partner-api.yml` (OpenAPI 3.1.0, "Bilt Partner API" v1.0.0, a.k.a. "Cart SDK"), 4471 lines
- `CS` = `specs/checkout-sdk.yml` (OpenAPI 3.0.3, "Bilt Checkout SDK" v0.3.0), 3838 lines

Citations are `file:line`, followed by a short verbatim quote. "NOT IN SPEC" means neither file says it.

**Which spec applies to Backed:** CS (the Checkout SDK). The PA "Cart SDK" session is for paying restaurant/POS checks. Its request has no line items or amounts and needs a check locator: PA:3003-3006 "`lookupUrl` or `metadata.reservationExternalId` resolves the check ... a request with neither is rejected." A PA token is also refused on CS routes: CS:141-142 "A token minted for a different Bilt partner API (for example the Cart SDK's `bilt-cart-partner-api` audience) is rejected on these routes."

## A. Environments
| Purpose | Staging | Production | Cite |
|---|---|---|---|
| Partner API base (both specs) | `https://staging.partnerapi.biltrewards.com` | `https://partnerapi.biltrewards.com` | CS:120-123, CS:508-512; PA:53, PA:132-136 |
| Token URL (both specs) | `https://staging.biltrewards.com/realms/enterprise-partner/protocol/openid-connect/token` | `https://www.bilt.com/realms/enterprise-partner/protocol/openid-connect/token` | CS:159-160, CS:2100, CS:2096; PA:117-118, PA:2940 |
| Hosted checkout page (CS) | `https://staging.biltrewards.com/checkout/{sessionId}#launchCode={launchCode}` | `https://www.bilt.com/checkout/{sessionId}#launchCode={launchCode}` | CS:346 |
| Consumer gateway (CS launch exchange; Bilt frontend only) | `https://api.staging.biltrewards.com` | `https://api.biltrewards.com` | CS:930-933 |
| Consumer gateway (PA `/public/cart/v1`; Bilt surface only) | `https://staging.api.biltrewards.com` | `https://api.biltrewards.com` | PA:54, PA:1307-1310 |

- Staging is the test environment: CS:328 "Both teams complete end-to-end testing in staging." and PA:68-70 "Integration testing happens against Bilt's **staging** environment ... with a staging client id and secret issued during onboarding."
- The two files give different staging consumer hosts (`api.staging.` in CS, `staging.api.` in PA). Our backend never calls either host (CS:935 "your backend never does"), so this does not block us.
- Separate secrets per environment: CS:318-319 "Staging and production have separate client secrets."

## B. Partner authentication (backend only)
- Grant type: CS:127-128 "**OAuth 2.0 client credentials** issued by Bilt's `enterprise-partner` Keycloak realm". CS:158 "Grant type | `client_credentials`".
- Request (CS:148-154): POST the token URL with `Content-Type: application/x-www-form-urlencoded` and the fields `grant_type=client_credentials`, `client_id=$BILT_CLIENT_ID`, `client_secret=$BILT_CLIENT_SECRET`. The response field is `access_token` (CS:357 `jq -er .access_token`).
- **Scope and audience are not sent on CS:** CS:135-138 "You do not request the audience or any scope yourself: Bilt binds the audience and the **`checkout.sessions:create`** scope to your client at onboarding — a plain client-credentials grant with your client id and secret is enough." CS:161-162 "Audience | assigned at onboarding (bound to your client; you never send it)". CS:2101 `scopes: {}`.
  - PA is different: it sends `scope=cart:sessions:read cart:sessions:write` with audience `bilt-cart-partner-api` (PA:111, PA:119-120). That does not apply to CS.
- Lifetime: CS:163 "15 minutes [CHECK: confirm realm client setting]". This is **unconfirmed** per CS:110-111 "Items marked **[CHECK: …]** describe operational details still pending confirmation". PA:121 states 15 minutes for the Cart API. CS:165 "Cache the token and refresh it shortly before expiry."
- Header: CS:144-145 "send it as `Authorization: Bearer <access_token>` on every request". The partner is identified from the token: CS:133-134 "Bilt identifies the partner from the token's `azp` (authorized party) claim".
- Capabilities: CS:169-171 "gated by a per-partner **capability** granted at onboarding — `hosted`, `headless`, or `refund` — and an unauthorized call is rejected `403 PARTNER_OPERATION_NOT_ENABLED`."
- Secret placement: CS:100-102 "Call them from your server using your client secret; never from a browser, mobile app, or any code shipped to customers."

## C. Member sign-in / member data (the discriminating question)
**Neither spec defines a member-facing sign-in.** There is no authorization-code, PKCE or OIDC login, no authorize URL, no redirect-URI rules for login, and no userinfo or profile endpoint: **NOT IN SPEC.** The only OAuth flow in either file is `clientCredentials` (CS:2098-2101, PA:2938-2943). The quotes below support this:
- CS:35-36 "Bilt resolves your customer identifier to the linked Bilt member; Bilt member ids are never part of this contract."
- PA:41-43 "No Bilt user token or reusable Bilt credential is ever returned to the partner."
- PA:38-40 "Bilt owns authentication and payment. The Bilt-hosted page recognizes returning customers automatically ... **your app renders none of this**."
- PKCE was removed: CS:986-987 "There is no PKCE verifier or challenge in this design — the launch code itself is the bearer authorization." The `codeChallenge` fields are deprecated and ignored (CS:2752-2770).
- **"Account linking" is named but never defined.** CS:220 "Send the customer through account linking first." CS:2170 and CS:2723 say "the same key you use for account linking." Neither file has a linking endpoint, URL, flow or parameters: **NOT IN SPEC.**
- Sign-in, as far as either spec describes it, happens inside Bilt's hosted page. PA:695-697 says the one-time-code prompt is "an **inline module inside the checkout page**".

Every place that returns member data, and what identifies the member:
1. CS `GET /partner/checkout/v1/customers/{integratorCustomerId}/default-payment-method` (CS:1629) and `.../payment-methods` (CS:1674). The key is our own `integratorCustomerId`, and the member must already be linked. They return card display data only: `last4`, `brand`, `type`, `expiryMonth`, `expiryYear`, `isDefault` (CS:2879-2915). There is no name, tier, points or member id: CS:2876-2877 "Carries no method identifiers and no PAN".
2. CS webhook `checkout.session.completed` `data.allocation.pointsAmount` (CS:3688-3691) "Bilt points applied; `null` when none were used." These are the points spent on that payment, not a balance.
3. PA webhooks `orderClosed` / `closedOrderUpdated` (dining checks only). `payments.mobileCheckoutMemberPayments[].member` carries `firstName`, `lastName`, `phone`, `email`, `rewardTier` (enum BLUE/SILVER/GOLD/PLATINUM) and `biltMemberId` (PA:4092-4123). These are conditional: PA:4097 "Present only when the diner paid while signed in to Bilt and the merchant is enabled for member data sharing".
- **No Bilt points-balance read exists.** The PA `PartnerPoints*` balance, spend and refund endpoints are ones the partner hosts and Bilt calls, for the partner's *own* points program: PA:481-482 "an **optional** capability for partners that operate their own loyalty-points program". These are not Bilt Points.

## D. Checkout, server side (CS hosted one-time payment)
`POST {base}/partner/checkout/v1/checkout-sessions` (CS:618-621, operationId `createCheckoutSession`). Headers: `Authorization: Bearer`, `Idempotency-Key` (required, CS:2104-2117), `Content-Type: application/json` (CS:369-372).

Request body `CreatePaymentRequest` (CS:2705-2770). Fields: CS:2707 `additionalProperties: false`; CS:2710 "Unknown properties are rejected with `400`."
- `integratorCustomerId`: required, 1-64 characters, pattern `^[A-Za-z0-9_.:~-]+$` (CS:2716-2724).
- `orderId`: required, 1-255 characters, same pattern. CS:2733-2734 "must exist on your side before you call this endpoint — Bilt only stores and echoes it".
- `lineItems`: required, 1-100 items (CS:2739-2747). CS:2744-2745 "All items must share one `currency`, and `integratorSkuId` must be unique".
  - `ExternalLineItem` (CS:2917-2979). Required: `integratorSkuId` (1-255), `lineItemType` (enum `[PRODUCT]`), `quantity` (1-1000), `unitPriceCents` (int ≥0), `amountCents` (int ≥0), `currency` (enum `[USD]`).
  - Optional `title` (1-100 characters). It is required when the context provider is `self-contained` (CS:2942-2944).
  - CS:2972-2973 "must equal `quantity × unitPriceCents` or the request is rejected with `400`."
- `metadata`: optional, at most 20 keys, string values of 500 characters or fewer, echoed on webhooks (CS:2981-2992). CS:2991-2992 "Do not include secrets, credentials, card data, or personal data."
- `redirectOverrides`: optional, hosted only. Fields `paymentSuccess`, `sessionCancel`, `sessionExpired` (CS:2772-2797). Each URL matches `^(https://[^\s/?#:@]+|http://localhost)(:[0-9]{1,5})?([/?#]\S*)?$` with max length 2048 (CS:2799-2806). Omitted fields fall back to the defaults Bilt has on file (CS:405-407).
- Do not send `codeChallenge` or `codeChallengeMethod` (deprecated, CS:2752-2770).

Response `200` (CS:665-682): `{ data: CheckoutSession }` (CS:3028-3107).
- Fields: `sessionId` (uuid), `mode` (`hosted`), `status` (`OPEN` at creation), `orderId` (echo), `amounts { subtotalCents, currency }` (CS:3201-3216), `launchCode` (`^lc_[A-Za-z0-9_-]{43}$`), `launchCodeExpiresAt`, `expiresAt`.
- There is **no checkout URL** in the response: CS:947-948 "no `checkoutUrl` and no reusable session credential exists at creation". We build the URL from the template in A.
- Replay: CS:631-634 "An idempotent replay while the session remains open and no launch has been consumed invalidates the active launch and returns a **fresh** launch code".
- `200` does not mean paid: CS:642-643 "`200` means the session exists. It does not mean the customer has paid".
- Errors: 400/401/403/404 `CUSTOMER_NOT_FOUND`/409/429/500/503 (CS:683-698). The table is at CS:213-226.

## E. Checkout, browser side
- It is a **browser redirect (or in-app WebView) to a Bilt-hosted page.** For the web there is no script, package, iframe or embedded component: CS:949-952 "Your app opens `{checkout-host}/checkout/{sessionId}#launchCode={launchCode}` in a browser tab or an in-app WebView; there is no native SDK to install." No browser JS SDK, init call or client-side events: **NOT IN SPEC.**
- The native Checkout Kits (`BiltCheckoutKit` iOS, `com.biltrewards:checkout-sheet-kit` Android, `@biltorg/checkout-kit` React Native, PA:661-664) are mobile only. Their events are `completed`/`cancelled`/`expired`/`error`/`close` (PA:685-691). The WebView bridge `BILT_CHECKOUT_OUTCOME` postMessage is described only by reference to `docs/mobile-sdk.md` (PA:707-712), which is not one of our two files. None of this is needed for a web app.
- **Launch code handling:** CS:628-629 says "Never place the launch code in a URL or log it." The only exception is the fragment: CS:953-956 "Keep the code out of URLs except for the `#launchCode` fragment on the Bilt checkout page: browsers do not send the fragment to servers ... and the page removes it on load."
  - CS:428-429 "The launch code is single-use and expires in about five minutes." If it expires, replay the create call with the same `Idempotency-Key` (CS:430-433).
- The Bilt frontend, not us, POSTs `/public/v1/checkout/sessions/{sessionId}/launch/exchange` (CS:934-936 "The Bilt frontend calls this endpoint — your backend never does.").
- Return to our app: CS:452-454 "the page sends you to the `paymentSuccess` URL ... with `sessionId` added to the query string". CS:499-501 says `orderId` is also added, but "That `orderId` is Bilt's internal order id, not the `orderId` you sent". With no cancel page, the browser goes back in history (CS:496-497).
- **Server vs browser:** the server holds the client secret, mints the token, creates the session, and returns only `sessionId` + `launchCode` to the browser for the redirect. The browser only navigates. The secret is never in the browser (CS:100-102).

## F. Confirmation
- **Webhooks are the source of truth:** CS:41-43 "**Webhooks are the source of truth for payment state.** A `200` or `202` from an endpoint means Bilt accepted the request, not that funds moved."
- **Poll endpoint (fallback):** `GET /partner/checkout/v1/checkout-sessions/{sessionId}` (CS:872-918), or `GET .../checkout-sessions?orderId=` (CS:825-851). CS:466 "After payment, `status` is `COMPLETED` and `checkoutPaymentId` is set." The read returns only the `CheckoutSession` projection, so **it has no points/card split.**
- **A redirect is not proof:** CS:503-506 "A redirect is not proof of payment ... Confirm the outcome with the `checkout.session.*` webhook or a session read before you act on the order."
- **Statuses** (CS:3054-3060): `OPEN`, `COMPLETED` (paid), `CANCELLED`, `EXPIRED`, `REVERSED` (full refund), `FAILED` (headless), and `CAPTURED` (legacy, reported as `COMPLETED`).
- **Webhook events** (CS:276-282): `checkout.session.completed`, `.cancelled`, `.expired`, `.failed` (headless), `.refunded`. The schemas are at CS:3415-3616.
  - `data` fields (CS:3460-3471): `sessionId`, `status`, `orderId` (ours), `configId`, `merchantCatalogId`, `checkoutPaymentId`, `failure`, `integratorCustomerId`, `metadata`, `allocation`, `refund`.
  - Delivery: at least once, unordered; dedupe on `webhook-id` (CS:297-299).
- **Signature:** Standard Webhooks, asymmetric Ed25519.
  - Headers `webhook-id` (`msg_<64-hex>`), `webhook-timestamp` (Unix seconds) and `webhook-signature` (space-separated `v1a,<base64>`) (CS:248-252, CS:2218-2254).
  - Signed content `"{webhook-id}.{webhook-timestamp}.{rawBody}"` over the raw bytes (CS:256-257).
  - Key format: CS:259-261 "`whpk_<base64>` (the key bytes are the base64-decoded value after the prefix)".
  - Reject timestamps more than 5 minutes off (CS:262-263). Accept if any signature verifies (CS:252).
  - The receiver URL is registered at onboarding (CS:235-237, CS:320-321).
- **Split:** `data.allocation` appears only on `completed` (CS:3653-3656) and holds:
  - `amountCents`: the card charge, nullable (CS:3664-3671).
  - `merchantSettledCents`: nullable.
  - `biltCashCents`: nullable.
  - `pointsAmount`: a points count, nullable (CS:3688-3691).
  - `credits[] {creditId, amountCents}` (CS:3693-3714).
  - The specs give **no points-to-dollars conversion rate** for Bilt points: NOT IN SPEC.
- **MANUAL-capture caveat:** CS:95-97 "Current `checkout.session.completed` events are not proof that a MANUAL payment settled: confirmation can leave it `AUTHORIZED`". Capture mode follows the merchant configuration (CS:55-56).
- Not usable today: payment read/capture/void, `paymentStatus`, and the `payment.*` webhooks (CS:47-51 "**Planned — not yet available.**", and the `x-status: planned` entries listed with `grep -n` on CS).

## G. Test mode
- Staging uses test cards only; production uses real cards: CS:347 "Cards | Test cards only | Real cards only; every payment is a real charge". CS:336-337 "You pay with a test card from step 3, so no real money moves."
- Test cards for staging, any cardholder name (CS:440-444):
  - Visa `4111 1111 1111 1111`, `03/30`, `737`
  - Mastercard `5555 4444 3333 1111`, `03/30`, `737`
  - Amex `3700 0000 0000 002`, `03/30`, `7373`
  - More cards: CS:446-448 points to the Adyen test-card list (not fetched).
- Test customers: CS:415-418 "If Bilt has set you up to send your own line items, `title` is required and any `integratorCustomerId` works. Otherwise, use a customer id your context provider knows, or the call returns `404 CUSTOMER_NOT_FOUND`."
- Webhook test delivery: PA:263-268 describes a test delivery with `data.id == "example"` for the Cart API. CS has no equivalent: NOT IN SPEC for CS.
- Test Bilt members with points balances, or a playground or sandbox console: **NOT IN SPEC.** CS:113 "All examples use the fictional integrator Acme and synthetic sandbox values."

## H. Constraints
- Currency: CS:228 "Currently only `USD` line items are accepted; any other currency is a `400`."
- Amounts: integer cents, ≥0, `amountCents = quantity × unitPriceCents`, quantity 1-1000, 1-100 line items, no negative or discount lines (CS:2962-2965 "a discount is not a line item"). Maximum order amount: NOT IN SPEC.
- Rate limits: CS:2409-2412 "Gateway-enforced; retry with backoff, honouring `Retry-After` when present. Per-integrator quotas are agreed during onboarding". The code is `RATE_LIMIT_EXCEEDED`, `retry: true` (CS:2425-2427). Numeric limits: NOT IN SPEC. The sync limit is unconfirmed (CS:1276-1277).
- Idempotency: CS:175-176 "Every `POST` endpoint requires an `Idempotency-Key` header (any string up to 255 characters; a fresh UUID per attempt is recommended)." A different body with the same key gives `409 IDEMPOTENCY_CONFLICT` (CS:180-181).
- Errors: branch on `error.code`, never on `message`. `retry` is a boolean and `requestId` is for support (CS:206-211).
- Session TTL: CS:639-640 "Session TTL is configured per integrator during onboarding." The value is NOT IN SPEC for CS. The example shows about 30 minutes (CS:681-682).

## I. Minimal env vars for a staging implementation (names only; values come from onboarding unless a public URL)
| Env var (proposed name) | Purpose | Spec basis |
|---|---|---|
| `BILT_TOKEN_URL` | OAuth token endpoint (public: staging URL in A) | CS:159, CS:2100 |
| `BILT_API_BASE_URL` | Partner gateway (public: `https://staging.partnerapi.biltrewards.com`) | CS:122, CS:345 |
| `BILT_CHECKOUT_HOST` | Hosted page origin (public: `https://staging.biltrewards.com`) | CS:346, CS:952-953 |
| `BILT_CLIENT_ID` | Confidential client id (secret-ish, from onboarding) | CS:152, CS:335-336 |
| `BILT_CLIENT_SECRET` | Client secret, server only | CS:153, CS:165-166 |
| `BILT_WEBHOOK_PUBLIC_KEY` | `whpk_…` Ed25519 verification key | CS:259-261, CS:320-321 |
| `BILT_REDIRECT_BASE_URL` (optional) | Our https origin for `redirectOverrides` | CS:2799-2806 |

No scope or audience variable is needed (CS:135-138). Names like `BILT_CLIENT_ID` and `BILT_CLIENT_SECRET` match the spec's own shell examples (CS:152-153).

## J. What can be built from the spec alone
1. **Member sign-in showing one member field: NOT IN SPEC.**
   - No member authorize/login flow exists, and no endpoint returns a member's name, tier, points balance or id (section C).
   - "Account linking" is referenced (CS:220) but its mechanism is not defined.
   - The nearest member data is not usable for sign-in:
     - Payment-method display fields for an already linked `integratorCustomerId` (CS:1629-1700).
     - `allocation.pointsAmount` after a purchase.
     - The dining-only `orderClosed.member.rewardTier`, which is conditional.
   - Sign-in stays a demo stub, or needs Bilt to document linking.
2. **Staging checkout plus server-side verification of a completed test purchase: PARTLY (the code is fully specified; access is gated on onboarding).**
   - Fully specified: the token mint, `POST /partner/checkout/v1/checkout-sessions`, the redirect URL, `redirectOverrides`, `GET .../checkout-sessions/{sessionId}` to check `COMPLETED`, Ed25519 webhook verification, the `allocation` split, and test cards.
   - Missing, and only Bilt can provide it:
     - Staging client id and secret, with the `hosted` capability and `checkout.sessions:create` scope bound (CS:314-317).
     - The `whpk_` key and webhook URL registration (CS:320-321).
     - Default redirect pages (CS:321-322).
     - The `self-contained` context-provider setup, without which an arbitrary `integratorCustomerId` returns `404 CUSTOMER_NOT_FOUND` (CS:415-418).
   - Also not in the spec: test members holding Bilt points, so a points-paid staging test cannot be planned from the spec. The token lifetime is still marked `[CHECK]`.
