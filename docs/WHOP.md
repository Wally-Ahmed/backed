# Whop: Backed Partners sponsor gate

Written Sun 12/13, about 4:00 AM.

Status: verified live with the real key at about 4:05 AM on localhost:5274, Sun 12/13. The key is Whop's "Read-only" preset (view payments, customers and products). The key is in the git-ignored .env only and was never printed.

## What it does

"Backed Partners" is a $29/mo Whop plan for local businesses that sponsor campaigns. The sponsor impact calculator (`/sponsor`) is the paid feature.

- A non-member sees an upsell card. It has the plan name, the price, a "Join Backed Partners on Whop, $29/mo" link to Whop's hosted checkout, and a "Check my membership" box for their Whop username.
- A member sees the calculator, with a "Backed Partners member, Checked with Whop" line.
- The check is one server-side call in the Netlify Function `whop-access`. The API key never reaches the browser.

## Verified API (from docs.whop.com)

**Check access.** `GET https://api.whop.com/api/v1/users/{id}/access/{resource_id}`

- Docs: https://docs.whop.com/api-reference/users/check-user-access and https://docs.whop.com/developer/guides/authentication
- `id`: "The user_ tag or username to check access for."
- `resource_id`: "An account (biz_), product (prod_), or experience (exp_) ID." We use the product, `WHOP_PRODUCT_ID`.
- Auth: `Authorization: Bearer <key>`. The docs accept "an Account API key, an App API key, an account access token, an account-scoped user token, or a user OAuth token".
- Response: `{ "has_access": boolean, "access_level": "customer" | "admin" | "no_access" }`.
- This endpoint replaces the old GraphQL `checkIfUserHasAccessToAccessPass`, `checkIfUserHasAccessToExperience` and `checkIfUserHasAccessToCompany` (https://docs.whop.com/developer/api/migrate-from-previous-versions). "Access pass" is now "product".

**Checkout link.** A plan's `purchase_url` has the form `https://whop.com/checkout/plan_xxxxxxxxxxxxxx` (https://docs.whop.com/api-reference/variants/retrieve-variant). We build it from `WHOP_PLAN_ID`, or use `WHOP_CHECKOUT_URL` as is.

**API keys.** The dashboard is https://whop.com/dashboard/developer. Sandbox keys are at https://sandbox.whop.com/dashboard/developer, and the docs say not to mix the two.

**Live probe, about 3:53 AM.** We called the endpoint with a deliberately fake key (`/users/whop/access/prod_test1234`). It answered **401**, so the route exists and wants auth. Through our function, that 401 opened the gate as designed ("fail open").

**Live with the real key, about 4:05 AM.**

Whop API, called directly:

| Call | Answer |
|---|---|
| `GET /products/prod_2PCORG3flyaME` | 200, "Backed Partners", visibility hidden |
| `GET /companies/biz_Lry0wvM36dB4fT` | 200; the owner is `wallydev` (`user_H13ETkZ6O4Y74`) |
| access check, `wallydev` | 200, `{"has_access":true,"access_level":"admin"}` (the owner, not a paying customer) |
| access check, `whop` (a real user who is not a member) | 200, `{"has_access":false,"access_level":"no_access"}` |
| access check, a made-up username | 404, "User not found" |

Our `whop-access` function, through the dev server with the key loaded:

| Query | Answer |
|---|---|
| (none) | `upsell`, `no_user`, with the real checkout link |
| `?user=wallydev` | `open`, `member`, `accessLevel: admin` |
| `?user=whop` | `upsell`, `not_member` |
| made-up username | `upsell`, `unknown_user` |
| `?demo=member` | ignored once a key is set: `upsell`, `no_user` |

The checkout link https://whop.com/checkout/plan_tD1dEZgxhF9bG resolves (HTTP 200 after a trailing-slash redirect).

## Not verified

- **A paying customer** (`access_level: customer`). Only the owner (`admin`) and non-members were checked. Nobody has bought the plan.
- **The deployed site.** No Netlify env vars are set, so the gate is off there and only `/sponsor?whop=demo` shows it.
- **Sandbox API host.** We do not know it. `WHOP_API_BASE_URL` can be set to any https whop.com host if needed.

## Identity (the honest limit)

The sponsor types their Whop username, and the server checks that username. This is **unauthenticated identity**: anyone who knows a member's username could unlock the calculator. The calculator is not sensitive, so that is acceptable for the demo.

The documented upgrade is "Sign in with Whop", OAuth 2.1 with PKCE (https://docs.whop.com/developer/guides/oauth): redirect to `https://api.whop.com/oauth/authorize`, exchange the code at `https://api.whop.com/oauth/token`, then check access for that user. It needs a registered Whop app (`app_` client id) and redirect URIs, so it was not built for this deadline.

## Fail open

A Whop problem never locks a screen that worked before:

| Situation | Result |
|---|---|
| No `WHOP_API_KEY` | Gate off, calculator open. Dev builds show "Whop gate off (no key)". |
| Whop 401/403/5xx, timeout (4 s), bad response shape, network error | Calculator open (`source: "error"`). The server logs the status code only. |
| The browser's call to `whop-access` fails | Calculator open |
| Key set, no username yet | Upsell |
| `has_access: false`, or Whop 404 (no such user) | Upsell, with a one-line reason |
| `has_access: true` | Calculator, "Backed Partners member" |

While the first answer loads (at most 1.5 s), the page shows only the title and "Checking Backed Partners access...". After that, or on any failure, the calculator shows. A non-member never sees the paid calculator flash. In dev with no key, the "Whop gate off (no key)" note links to the demo path.

## Demo path ("Whop sandbox/demo")

With no key set, open `/sponsor?whop=demo`:

1. The upsell card shows the "Whop sandbox/demo" badge.
2. "Simulate membership (Whop sandbox/demo)" calls the same function with `?demo=member`.
3. The calculator unlocks with "Backed Partners member" plus the "Whop sandbox/demo" badge.

The demo card shows the real checkout link too. The server ignores `demo` once `WHOP_API_KEY` is set.

## Backed's Whop ids (not secret, defaults in code)

- Business: `biz_Lry0wvM36dB4fT`
- Product "Backed Partners": `prod_2PCORG3flyaME`, page https://whop.com/backed-3e6c/backed-partners. Whop gates by product, and there is no `pass_` id.
- Plan, $29/mo, unlisted: `plan_tD1dEZgxhF9bG`. Checkout: https://whop.com/checkout/plan_tD1dEZgxhF9bG. This is the documented format, but the link has not been opened.

## Env vars

| Name | Required | Secret |
|---|---|---|
| `WHOP_API_KEY` | for the real gate | **yes**: server only, set with `pbpaste \| npm run env:set -- WHOP_API_KEY` |
| `WHOP_PRODUCT_ID` | optional; default `prod_2PCORG3flyaME` (Backed Partners) | no |
| `WHOP_PLAN_ID` | optional; default `plan_tD1dEZgxhF9bG` ($29/mo, unlisted) | no |
| `WHOP_CHECKOUT_URL` | optional, overrides the plan link | no |
| `WHOP_API_BASE_URL` | optional, default `https://api.whop.com/api/v1` | no |

## Files

- `netlify/functions/whop-access.ts`: the function (GET only).
- `netlify/functions/_lib/whop.ts`: config, the fetch with a timeout, and the decision.
- `shared/whop.ts`: the pure gate decision, username check and client view.
- `src/components/WhopUpsell.tsx`: the upsell card.
- `src/pages/SponsorCalculator.tsx`: the gate wiring.
- `tests/whop/whop.test.ts`: 24 tests, with a mocked fetch and no network.
