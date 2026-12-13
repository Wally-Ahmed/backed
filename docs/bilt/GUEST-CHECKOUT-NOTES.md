# Bilt Checkout: guest hosted session for one custom line item (staging)

Research notes from 2026-12-13. No Bilt API host was called. `CS:n` is a line in `specs/checkout-sdk.yml`.

**Sources**
- The docs site https://developers.bilt.com/docs/ is a Scalar viewer of two files: `{ url: 'specs/checkout-sdk.yml', title: 'Checkout SDK', slug: 'checkout-sdk' }`. The live file at https://developers.bilt.com/docs/specs/checkout-sdk.yml is byte-identical to our saved copy.
- So the "Checkout SDK quick start" (https://developers.bilt.com/docs/#checkout-sdk/description/quick-start) is CS:332-472. I read it as the page's source; it was not rendered in a browser.
- The site root links only to /docs/ and /playground/ ("Bilt Checkout Studio", a preview tool). Neither the root's HTML nor the /docs/ HTML mentions "hackathon" or "guest".

## 1. What "guest" means
- **"guest" and "anonymous" appear nowhere in the Checkout spec.** They appear only in:
  - the Cart spec (dining payments, `mobileCheckoutGuestPayments`, `anonymousUserId`);
  - Studio's JS bundle, where "Buyer · session memberType" offers Member / Customer / Guest.
- In Studio, memberType is a **merchant-config / session setting, not a request field**:
  - it is serialized as `accepted_payment_methods_config:{[memberType]:...}` and `_session:{memberType}`;
  - Studio's own create-session payload has the same fields for every buyer type: `{integratorCustomerId:"cust_studio_demo", orderId, lineItems, metadata}`. Only a demo `metadata.buyer` label differs.
  - Guest buyers get no Bilt card, points, credits or Bilt Cash: "Guests, and buyers without a saved card, see the inline list" (Studio). They pay by card, Apple Pay or Google Pay, and get a "+ Add guest info" block.
  - Inference: "guest checkout only" is how Bilt configured the shared merchant, not something we send.
- **`integratorCustomerId` is still required.** CS:2711-2714 lists `required: integratorCustomerId, orderId, lineItems`, and CS:2707 has `additionalProperties: false`. There is no documented guest value and no field to mark a session as a guest.
- **The deciding sentence** is CS:415-418: "If Bilt has set you up to send your own line items, `title` is required and any `integratorCustomerId` works. Otherwise, use a customer id your context provider knows, or the call returns `404 CUSTOMER_NOT_FOUND`."
- **"Context provider" and "self-contained"** appear only at:
  - CS:2942-2946: `title` is "Required when your Bilt-configured context provider is `self-contained` ... Partners whose titles come from Bilt's catalog lookup may omit it";
  - the 503 rows of CS:226.
- **`configId` and `merchantCatalogId`** are output only, on webhook `data` (CS:286-287, CS:3489-3498). They are never request fields.
- **What to omit:** unknown properties (400, CS:2710), the deprecated `codeChallenge*` fields (CS:2752-2770), and `metadata` with personal data (CS:2991-2992).

## 2. Quick start sequence (CS:332-470)
1. **Token.** POST `https://staging.biltrewards.com/realms/enterprise-partner/protocol/openid-connect/token`, form-encoded, with `grant_type=client_credentials`, `client_id` and `client_secret`. The response field is `.access_token`. No scope or audience is sent.
2. **Create.** POST `https://staging.partnerapi.biltrewards.com/partner/checkout/v1/checkout-sessions` with headers `Authorization: Bearer`, `Idempotency-Key: $(uuidgen)` and `Content-Type: application/json`. The quick start's body (CS:374-391):
   `{"integratorCustomerId":"acme_customer_sandbox_123","orderId":"acme_order_sandbox_456","lineItems":[{"integratorSkuId":"acme_membership_monthly","title":"Acme membership (monthly)","lineItemType":"PRODUCT","quantity":1,"unitPriceCents":4900,"amountCents":4900,"currency":"USD"}],"redirectOverrides":{"paymentSuccess":"http://localhost:3000/checkout/success","sessionCancel":"http://localhost:3000/cart","sessionExpired":"http://localhost:3000/checkout/expired"}}`
   Expect `200` with `status: OPEN`. To start another test while one is open, "change `orderId`" (CS:414-415).
3. **Pay.** Open `https://staging.biltrewards.com/checkout/$SESSION_ID#launchCode=$LAUNCH_CODE` and pay with a test card.
4. **Check.** GET `.../partner/checkout/v1/checkout-sessions/$SESSION_ID`. Expect "`status` is `COMPLETED` and `checkoutPaymentId` is set" (CS:466).

**Compared with SPEC-NOTES A, B and D: no differences.** They are the same file: same hosts, path, headers, empty scope and fields.

**The Cart oddity is the site's own config.** Cart SDK is the `default: true` source, its scheme preselects `selectedScopes: ['cart:sessions:read', 'cart:sessions:write']`, and the Checkout scheme says "take no scopes" with `selectedScopes: []`. The Checkout quick start uses `/partner/checkout/v1/checkout-sessions` with no scope. A Cart-audience token is rejected on Checkout routes (CS:141-142).

## 3. "Load a cart"
- **There is no partner cart, catalog or sync route in CS.** The paths are only sessions, headless payments (`/sync` = synchronous charge), refunds, payment methods, planned payment routes, and the Bilt-frontend launch exchange.
- "Load a cart" = send the cart inline as `lineItems` (CS:2739-2747, "Sealed list of what is being paid for").
- Whether the shared merchant is `self-contained` (our inline titles used) or uses "Bilt's catalog lookup" (titles ignored) is Bilt-side config. Only the first call shows it.
- **The spec does not say whether SKUs must exist in a merchant catalog**, so this note makes no claim either way.
- **`title` is optional in the schema but required for self-contained** (CS:2942-2944). Always send it: it is "ignored" for catalog partners (CS:2945-2946).

## 4. Redirects
- **`redirectOverrides` is honoured on hosted sessions** (CS:489-494). Each URL must be "`https`, or `http://localhost` with any port" (CS:408-409). The pattern is CS:2803, max length 2048.
- `http://localhost:45454/...` matches. `http://127.0.0.1` does not.
- **On return**, Bilt adds `sessionId`, and `orderId` when present. "That `orderId` is Bilt's internal order id, not the `orderId` you sent" (CS:499-501). Without a cancel page, the browser goes back in history (CS:496-497).
- **Studio-only hint, not a fact:** Studio's generated merchant config has `redirects:{..., allowedUrls:["https://*.example.com"]}`, labelled "Config-only fields (... redirects.allowedUrls)". A shared hackathon merchant may hold an allowlist the yml never mentions.
- **Inference: on a merchant shared by every team, the "default pages Bilt has on file" are not ours.**
  - `redirectOverrides` is our only way back to our app.
  - Our adapter silently drops the overrides when the origin fails the pattern, so the dev origin must be `http://localhost:<port>` or https.
  - If a `400` names a redirect field, retrying without overrides (with a new orderId and key, section 6) lands the buyer on someone else's page. Confirmation must then come from polling our stored `sessionId`.

## 5. Confirmation
- **The session read** is GET `/partner/checkout/v1/checkout-sessions/{sessionId}` (CS:872), or `?orderId=` (CS:825-851).
- **Statuses** (CS:3052-3060): `OPEN`, `COMPLETED`, `CANCELLED`, `EXPIRED`, `REVERSED`, `FAILED`, and legacy `CAPTURED`. Paid = `COMPLETED` plus `checkoutPaymentId` (CS:466, CS:3071-3078).
- **Nothing in the spec makes guest sessions behave differently.**
- **Webhooks:** the webhook URL and `whpk_` key are registered per partner at onboarding (CS:320-321).
  - Inference: on credentials shared by every team, we will likely get no webhooks, so the session read is our confirmation path.
  - Caveat: MANUAL capture can show `COMPLETED` while the payment is still only `AUTHORIZED` (CS:95-97).
  - Shared credentials also mean other teams can read our sessions and share our `orderId` and `Idempotency-Key` namespace. Prefix both.
- **Test cards** (CS:440-444, any cardholder name):
  - Visa 4111 1111 1111 1111, 03/30, 737
  - Mastercard 5555 4444 3333 1111, 03/30, 737
  - Amex 3700 0000 0000 002, 03/30, 7373

## 6. Our staging adapter compared with a guest session
**The body already matches the quick start field for field.** It sends `integratorCustomerId`, `orderId`, one `lineItems` entry (`integratorSkuId`, `title`, `PRODUCT`, qty 1, `unitPriceCents` = `amountCents` = 1200, `USD`) and optional `redirectOverrides`. No field change is needed. The flow changes:
1. **Customer id.** The adapter throws "reconnect" unless the stub sign-in already stored an `integratorCustomerId`.
   - Guest path: generate a server-side opaque id that matches `^[A-Za-z0-9_.:~-]{1,64}$`, for example `backed_guest_<random hex>`, per checkout or per browser. Personal data must not go into it.
2. **Fallback id.** If Bilt answers `404 CUSTOMER_NOT_FOUND`, we need a customer id from Bilt. Make it configurable (e.g. an env var) rather than code.
3. **Idempotency key.** The key is derived from the checkout id. If a failed call's body changes (fixed title, dropped redirects), a retry with the same checkout may return `409 IDEMPOTENCY_CONFLICT` (CS:180-181). The spec does not say whether a request rejected with a 4xx records its key.
   - After any 4xx, retry with a NEW checkout/order id.
   - Keep the same key only to refresh an expired launch code (CS:430-433).
4. **Return page.** Look the session up by our stored `sessionId` or Bilt's appended `sessionId`. Never trust the query `orderId` (Bilt's own), and never treat the redirect as payment (CS:503-506).

**Only the first live response can settle**, decoded with CS:213-226:
- `200 OPEN`: the guest setup accepts any customer id with inline items.
- `400 LINE_ITEM_TITLE_REQUIRED` / `LINE_ITEM_*` / `BAD_REQUEST`: a field problem. `message` names it, which may be a redirect allowlist.
- `401 PARTNER_AUTHENTICATION_REQUIRED`: a bad or expired token, or the wrong audience (for example Cart credentials).
- `403 PARTNER_NOT_CONFIGURED` / `PARTNER_OPERATION_NOT_ENABLED` / `PARTNER_SCOPE_REQUIRED` / `PARTNER_CLIENT_ID_*`: no `hosted` capability or Checkout registration. Bilt has to fix it.
- `404 CUSTOMER_NOT_FOUND`: not self-contained. Ask Bilt for a known customer id.
- `409 IDEMPOTENCY_CONFLICT`: a key reused with a different body (or another team's key).
- `503 IDENTITY_RESOLUTION_UNAVAILABLE` / `PARTNER_CATALOG_INVALID` / `PARTNER_CONTEXT_PROVIDER_UNAVAILABLE`: a catalog or context-provider path is in play. Inline items may need SKUs Bilt knows. Retry once, then ask Bilt.
- `429`/`503`: retry with backoff.
- Also unsettled: session TTL (CS:639-640), the token lifetime (`[CHECK]`, CS:163), whether the hosted page asks a guest for contact info, and whether the merchant uses MANUAL capture.
