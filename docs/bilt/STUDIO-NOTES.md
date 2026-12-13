# Bilt Checkout Studio: what it can and cannot do for Backed

Page: https://developers.bilt.com/playground/ ("Bilt Checkout · Studio"). Inspected 2026-12-13 (bundle
`/playground/assets/index-CijevTMi.js`, last-modified Fri, 11 Dec 2026). Method: response headers via curl,
the bundle read as text, then an isolated headless Chrome driven over CDP. The parent page was
http://127.0.0.1:5291 for the frame test. No sign-in, no typing into card fields, no calls to Bilt API hosts.

## 1. Framing
- Headers on `/playground/`, `/playground` (no redirect hop, same 200) and the JS bundle carry **no
  `X-Frame-Options` and no `Content-Security-Policy`** (so no `frame-ancestors`). Server: Vercel. Also present:
  `access-control-allow-origin: *` and `strict-transport-security`.
- By reading only: the bundle has no frame-busting code. It never reads `window.top`, `top.location` or
  `self!==top`, and its only `location` uses are React internals (no `location.href=` or `.assign`).
- In the browser, an `<iframe src="https://developers.bilt.com/playground/">` on the 127.0.0.1 parent
  **rendered fully**. The iframe fired `load`, and there was no refusal and no console message. Inside the
  frame `window.self!==window.top` was `true`, and the app ran normally.
- On an https origin (Netlify): the headers do not depend on the parent origin, so framing should work
  there too. **This was not tested on an https parent.** It is not a contract either: Bilt can add headers
  at any time.
- What gets framed is the **whole Studio**: a config sidebar (merchant name, colors, buyer type, payment
  methods, capture, redirects) plus a fake browser window showing "checkout.bilt.com/checkout/<uuid>". At
  375 px the sidebar stacks above the preview, and the checkout starts about 2,400 px down the page.

## 2. Inputs
- **No external inputs.** The bundle has no `URLSearchParams`, no `location.search` or `location.hash` read,
  no `message` listener, and no localStorage or sessionStorage. Everything is React `useState` defaults.
- Line items are a hard-coded constant: `Xu=[{sku:"sku_trail_jacket",name:"All-Weather Trail
  Jacket",...,priceCents:18900},{sku:"sku_merino_beanie",name:"Merino Beanie",qty:2,priceCents:3500}]`.
  Tax is `T1=.08875` (by reading only). The ORDER is always the same $281.99 (Subtotal "25,900 pts or
  $259.00", Tax $22.99); tips, points and credits change only what is charged (seen: $0.00 with both on).
- Browser check: loading `/playground/?amount=1200&currency=USD&orderId=backed_test_1&item=Holiday%20grocery%20bag#amount=1200`
  changed nothing. The total was still $281.99, and "1200", "backed_test_1" and "grocery" appear nowhere.
- The only things a user can change are the sidebar fields: merchant name (default "Brand X"), accent
  color, buyer type (Member / Customer / Guest), payment-method and module toggles, capture mode, session
  TTL, and two text fields, `redirects.paymentSuccess.web` and `redirects.sessionExpired.web`. None of these
  can be set from outside the page.

## 3. Outputs
- **Nothing leaves the page.** The test hooked `postMessage`, `window.open`, `fetch`, XHR, `sendBeacon`,
  storage writes and a top-level `message` listener before load, and logged every network request and frame
  navigation. Through the whole flow (pay, success, refund, headless repeat, new session) the hooks logged
  `[]`. The only requests were the page, its JS bundle and two images from images.unsplash.com.
- **The redirect field is cosmetic.** The success redirect was set to a local return page, then "Pay now"
  was clicked. The page stayed on `https://developers.bilt.com/playground/`, and no navigation happened. The
  success screen still says "Bilt redirected the buyer back to Brand X." The field only feeds the simulated
  config. By reading only: `redirectSuccess` appears only in that config object, which also hard-codes
  `allowedUrls:["https://*.example.com"]`; the bundle contains no navigation code at all.
- **Inside the iframe:** "Pay now" was clicked in the framed Studio. The frame showed "Payment complete
  $281.99 … CAPTURED". The parent's `message` log stayed `[]`, and the frame's URL did not change.
- The session id (shown in the fake URL bar) and the `checkoutPaymentId` are browser-made
  `crypto.randomUUID()` values (by reading only; seen changing on every new session). The "webhooks" are text in a "Behind the scenes · partner API & webhooks"
  panel, for example `POST [→ partner] your webhook endpoint` with `{"type":"checkout.session.completed",
  ...,"configId":"cfg_studio_demo",...}`. Nothing is actually sent.
- **Plainly: the Studio reports a completed payment to nothing outside itself.** A host app cannot read a
  completion: not by message, redirect, URL or network call.

## 4. Flow and labels (full-page shots at 1280 and 375 wide for steps 1-5; viewport shots 1280x900 and
375x812 for the Studio's "Mobile" preview, the Guest card form and Cancel. Manual capture not captured.)
1. **Review and pay** (Member). Header "✕ … Powered by BILT"; sections Guest info (Alex Morgan,
   +1 (555) 010-0100), Delivery (500 Market St, San Francisco), "Pay with": **Bilt Credits** "2 available"
   and **Bilt Points** "Get up to $281.99 off" toggles, then "Pay the rest with · Bilt Card 4242". Terms
   line, then the summary card: "3 items · Brand X", Subtotal "25,900 pts or $259.00", Delivery fee Free,
   Tax $22.99, **Total $281.99**, **Pay now**, and "Rewards +281 Bilt Points".
2. **Split** (Points and Credits both on): "Bilt Credits · 2 applied ($15.00)", "Bilt Points · Redeeming
   26,699 pts". Summary rows "Bilt Points (26,699 pts) -$266.99", "Credits -$10.00", "Bilt Cash -$5.00",
   Total $0.00, "Rewards +0 Bilt Points". The sidebar has "All or nothing" / "Partial" for the points
   strategy (only the default was tried).
3. **Customer**: "Payment method · Apple Pay", no points or credits. **Guest**: "+ Add guest info", Apple
   Pay, Google Pay, "+ Debit or credit card". Opening that row shows static sample values (nothing typed):
   Cardholder name Alex Morgan, Card number 4242 4242 4242 4242, MM/YY 12/30, CVV 123, Zip Code 94105.
4. **Success**: "Captured · Payment complete · $281.99 · Bilt redirected the buyer back to Brand X.",
   Merchant, "Paid with bilt card ···· 4242", Status CAPTURED, checkoutPaymentId. Buttons: "Refund
   $281.99", "Repeat order headless (card on file)", "Start a new session".
5. **Refunded**: "Refunded · REVERSED · Payment refunded … the session is REVERSED", and the panel adds
   `checkout.session.refunded`. **Headless repeat** made no request or navigation (its panel text was not
   read). **Cancel (✕)** starts a fresh session on the same page. The "Mobile" toggle narrows the preview.
- How it labels itself as simulated: "Preview · simulated session, no real payment" above the preview,
  and "Simulated, but shaped like the public Checkout SDK contract: create session → launch-code exchange
  → confirm (authorize + capture) → checkout.session.completed webhook."

## 5. Terms and notices
- The Studio page has no terms, license or usage notice, and nothing about embedding or linking. Its
  "refund policies / terms and conditions / Terms of Service / Privacy Policy" are `<a>` elements with no
  `href` (by reading only: placeholders). Real links: "API Docs →" to `/docs/`, and, by reading only,
  under "Merchant managed": "To set up a merchant-managed implementation, reach out to checkout@bilt.com."
- `/docs/` (a Scalar API reference over `specs/partner-api.yml` "Cart SDK" and `specs/checkout-sdk.yml`
  "Checkout SDK") links to the Studio as "Checkout Studio" in its header. Neither spec mentions the Studio
  or playground. The Checkout SDK spec says: "All examples use the fictional integrator Acme and synthetic
  sandbox values."

## Decision: option (c), our own stub restyled after the Studio, plus a link out
- (b) is out because nothing can be prefilled.
- (a) is technically open: framing works by headers and by the localhost test. It is passed over because
  the frame would show a fixed **$281.99 "Brand X" jacket order** and a developer config sidebar inside our
  **$12 grocery-bag** step. It also tells the host nothing, so our app could not truthfully react to it.
  The conductor may overrule; see the note at the end.
- **What Backed may claim:** "Purchase recorded in Backed's demo ledger (simulated, no payment taken)."
  The $2 sponsor add is triggered by **our own** ledger entry. Never say or imply "Bilt confirmed",
  "paid with Bilt" or "Bilt payment id": the Studio never reports anything to us. Ids we show are our own
  (for example `backed_demo_…`), never presented as Bilt's.

### Implementer recipe
- Stub screens, mirroring the Studio's steps with our item:
  1. "Review and pay": item "$12 holiday grocery bag", a "Pay with" area whose points/credits toggles
     are labelled "sample values", a Total, and a "Pay now" button.
  2. "Payment complete · $12.00", then a status row "Recorded in Backed ledger".
- Do not copy Bilt's logo, "Powered by BILT" or the fake `checkout.bilt.com` URL bar onto our stub.
- Banner on the stub: "Backed demo checkout, modeled on Bilt's Checkout Studio. Simulated, no real
  payment."
- Link: `<a href="https://developers.bilt.com/playground/" target="_blank" rel="noopener noreferrer">See Bilt's Checkout Studio</a>`,
  with the caption "Bilt's own simulated checkout (opens in a new tab; it does not connect to Backed)".
  Use no query parameters; it ignores them.
- If (a) is chosen anyway: `<iframe src="https://developers.bilt.com/playground/" title="Bilt Checkout
  Studio (simulated)" referrerpolicy="no-referrer" loading="lazy" style="width:100%;height:900px;border:0">`.
  A sandbox attribute was not tested. There is no message shape to listen for, so the purchase must still be
  confirmed by our own button, and the UI must say the framed order is Bilt's demo order, not ours.
