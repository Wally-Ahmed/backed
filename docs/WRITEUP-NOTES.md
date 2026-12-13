# Backed: notes for the Tally submission

Written Sun 12/13, about 2:00 AM. Updated about 2:56 AM. Use these as raw material. Check each claim against the app and the Bilt notes before pasting it into the form.

## What it is, and the Bilt member problem

Backed is crowdfunding for your own neighborhood, paid in Bilt Points. A Bilt member starts a small campaign. Backed reviews it before it goes live. Neighbors back it with points. Each new supporter unlocks a fixed dollar match from a local sponsor, up to a cap. A backer can also buy a $12 holiday grocery bag from the sponsor, and that adds $2 to the campaign.

The member problem: Bilt's own newsroom says members gave more than a million points in about five weeks after donations launched, about 1,400 points on average, to three national nonprofits. People want to give with their points. There is no way to give to something on their own block. Backed makes that giving local and collective, and the sponsor match gives a local business a reason to join.

Points are never cashed out or moved between members. In the demo the purchase gives nothing back, like a donation.

## What works end to end

Checked in a real browser at phone and desktop widths, on the simulator (9 steps, all pass):

1. Discover shows six seeded campaigns.
2. Connect Bilt (demo stub).
3. Start a campaign. A goal over 50,000 points is blocked. A valid one shows "Pending review".
4. Reviewer view: six checks, then Approve. The campaign appears on Discover.
5. The pantry campaign shows 34,300 of 50,000 points, 49 supporters, $147 of $150 match used.
6. Give 100 points. You are the 50th supporter. $3 unlocks, so it reads $150 of $150. A second gift gets no match.
7. Buy the $12 bag. The campaign gets +$2, added once. Reopening the return link adds nothing.
8. Sponsor calculator: $250 cost, $30 profit, 12%, break-even 32. A higher match turns the result red.
9. Reset demo restores the seed.

At 2:39 AM: typecheck clean, 449 tests passing, build passing. Re-run `npm test` before submitting and update this line.

Verified live against Bilt staging (about 1:40 AM): token, create a checkout session with our own line item, read the session.

Verified live against Bilt staging, a real purchase (Sun 12/13, about 2:55 AM, `npm run dev:bilt:staging` on `localhost:45454`): "Buy the bag, $12" opened Bilt's hosted page, which asked for a phone number, and "Continue as guest" was chosen. The total was $12.00, paid with the spec's test Visa, so no real money. Back in the app it said "+$2 sponsor contribution added". After a reload the campaign shows "Plus $2 from grocery purchases" and nothing was added twice. The sponsor match meter did not change ($147 of $150 used in that session). The server confirmed it by reading the checkout session (the poll path). The stored demo session shows one staging checkout, status paid, credited once, 1,200 cents, and one $2 sponsor contribution tied to it. No webhook was received, as expected on the shared credentials. The dev server log prints no checkout lines, so the confirmation comes from the stored session. This worked only after a person unlocked the page password wall (gap 1 below). The purchase was made in a session that was also signed in with a real Bilt account through the Member MCP, but the checkout itself was a guest checkout.

Not verified: anything on Netlify (nothing is deployed), webhooks, a points-funded purchase, and a member (non-guest) checkout.

Verified live against Bilt production: a real Member MCP sign-in. Run once with a real account at about 2:45 AM on `localhost:45454`: Bilt showed its consent screen, Allow was pressed, and no code or password was asked for. The app came back signed in, showing an offers count as the one live field. The server log (fixed codes only) reads `source=offers; a=declined b=no_given_name c=ok`: one tool that Bilt annotates as read-only was picked and called and answered with a declined result, the tokens carried no first name, and `get_offers` then gave the count. The log does not name the first tool (that needs `BILT_MCP_DEBUG=1`).

## How Bilt Checkout and the Member MCP are used

Bilt Checkout (staging, `npm run dev:staging`):

- The server gets a client-credentials token, then creates a hosted checkout session with our own $12 "holiday grocery bag" line item and a random guest customer id. It sends our own order id and idempotency key, because every team shares the same credentials.
- The browser is sent to Bilt's hosted page with a launch code in the URL fragment. The code is never stored or logged.
- Confirmation is by reading the session. A purchase counts only when the status is `COMPLETED`, a payment id is set, and the order id and amount match ours. The browser never tells the server a payment is paid. Webhook verification is built but we expect no webhooks on shared credentials.
- The +$2 is credited once per checkout.

Member MCP (production, read-only, `npm run dev:bilt`, port 45454 only):

- OAuth with PKCE against Bilt's hackathon client. The access token lives only in local variables during the callback. It is never stored, logged or sent to the browser.
- It calls tools with no arguments, at most 4 requests per sign-in. Booking, cancelling, freezing and similar tools are on a hard deny list (name, word and annotation checks).
- A tool is picked automatically only when Bilt's own annotations say `readOnlyHint: true`, it passes the hard deny list, it takes no required arguments, and it matches one of the pick rules (points balance, rewards balance, status tier or member profile). A read verb such as `get_` or `list_` at the start of the name is not enough. The tool set by the operator (`BILT_MCP_MEMBER_TOOL`) and the documented `get_offers` fallback are gated by the hard deny list only.
- If Bilt's tools carry no annotations, nothing is picked automatically. The sign-in then shows the offers count or a plain "signed in" field. In our one live run Bilt did annotate at least one matching tool as read-only: it was picked and called, and it answered with a declined result, so the page showed the offers count.
- The `state` sent to Bilt is a single-use nonce alone. It does not contain our demo session id. The server keeps a short-lived entry (10 minutes, used once) that maps the nonce to the session, so the callback can find the session without a header.
- A member signed in with a real Bilt account has no stored points balance in this app. Giving is labeled as simulated, not capped: the button reads "Give 100 points (simulated)" and the confirmation says "Signed in with your real Bilt account. This demo's ledger is simulated: no points leave your Bilt account."
- It works only on `localhost:45454` (or `127.0.0.1:45454`), because those are the only two redirect URIs Bilt allows for the hackathon client. The deployed site uses the labeled demo stub.

## What is demo data

- All campaigns, organizers and sponsors are fictional and labeled "Demo data".
- Donated points and the campaign ledger are simulated and kept per browser. No points move anywhere, including for a member signed in with a real Bilt account (gifts then read "(simulated)").
- By default the Bilt connection and the checkout are labeled stubs.
- The "Funds used" proof line on the funded campaign is seeded.
- The sponsor calculator uses illustrative assumptions.
- In staging mode the screen says "no real charge".

## What is missing from Bilt Checkout and the Member MCP

Each item: what we hit, why it matters, a suggested fix.

### The five that blocked us most

Paste-ready summary (about 75 words):

Five gaps blocked us most. Bilt's staging checkout page sits behind an undocumented password that we got only from an organizer's Discord post, not from the guide. The guide has two rows both labeled "Client ID", and the wrong one fails with a vague error. The guide says "guest mode" but the spec never mentions guests. Shared credentials mean no per-team webhook, so we expect to poll. The create response has no checkout URL, only a launch code that lasts about 5 minutes.

1. **The hosted staging checkout page is behind an undocumented password wall.**
   - What we hit: `https://staging.biltrewards.com/checkout/<id>` answered 401 with a "Protected Page" password prompt before any Bilt page loaded, while the token and API hosts were fine. We saw this from one machine on one network, and neither the track guide nor the Checkout spec mentions a password. The shared event password was posted by an organizer in the hackathon Discord (#bilt-track). We got through only after a person typed it, and then the purchase worked.
   - Why it matters: without a password from somewhere outside the docs, a team can create a session but cannot see the page or pay. A team that does not read the Discord would never find it.
   - Suggested fix: give hackathon teams the page password or a share link, or lift the wall for sessions made with hackathon credentials, and mention it in the track guide.

2. **The track guide has two rows labeled just "Client ID", and the MCP one fails on the Checkout token call.**
   - What we hit: the guide has two tables, "Bilt MCP setup" and "Bilt Checkout setup", and each has a row labeled "Client ID". The MCP client id (`hackathon-connector`) on the Checkout token call answers 401 `invalid_client`.
   - Why it matters: the error does not say the id is the wrong kind, so it looks like a broken credential.
   - Suggested fix: label the rows "Checkout client id" and "MCP client id", and make the error say which product the id belongs to.

3. **The guide says Checkout is "guest mode only", but the Checkout spec never mentions guests and still requires `integratorCustomerId`.**
   - What we hit: no field marks a session as a guest, and the spec says any `integratorCustomerId` works only if Bilt set you up to send your own line items. We sent a random id with our own line item and it was accepted, but we had to infer that.
   - Why it matters: builders cannot tell whether to invent an id, ask Bilt for one, or expect `CUSTOMER_NOT_FOUND`.
   - Suggested fix: document the guest setup: what to send as `integratorCustomerId`, and that inline line items are allowed.

4. **Shared hackathon credentials mean no per-team webhook, so we expect polling the session to be the only way to confirm a payment.**
   - What we hit: the webhook URL and key are registered per partner at onboarding, and every team uses the same credentials. We have not seen a webhook arrive.
   - Why it matters: teams must poll. Teams also share one order id and idempotency key space, and likely can read each other's sessions (our inference), so we prefixed our own ids.
   - Suggested fix: per-team credentials or a per-team webhook URL, or at least say in the guide that polling is expected.

5. **The create-session response has no checkout URL, and the launch code in it is single use and lasts about 5 minutes.**
   - What we hit: the client must build `{host}/checkout/{sessionId}#launchCode=...` itself from the launch code. The spec says a replay with the same idempotency key gives a fresh code only while no launch has been used, and we assume (not seen) that a replay after that returns none.
   - Why it matters: a slow tester, or one stuck at the password wall, can spend the code.
   - Suggested fix: return a ready checkout URL, and a documented way to get a fresh launch code for an open session.

### Smaller gaps, from our notes

Checkout:

- The card fields on the hosted page are in an iframe that drops characters when they are typed fast. What we hit: the number has to be entered key by key, so a fast paste or an automated fill fails. Why it matters: it breaks automated tests, password managers and paste. Fix: say so in the guide, or accept paste and fast input in the staging card fields.
- The token lifetime is marked unconfirmed in the spec. We saw `expires_in` of 900 seconds (15 minutes) once.
- The session read has no points and card split. `allocation.pointsAmount` appears only on the `checkout.session.completed` webhook, which shared credentials do not get. So a points-funded purchase cannot be told from a card purchase.
- Return URLs must be `https` or `http://localhost`. `http://127.0.0.1` is rejected, while the MCP guide allows `127.0.0.1`. If our URL does not fit, Bilt falls back to default pages it has on file. ASSUMED: on a shared account those are not ours.
- Two specs name two different checkout-session paths and two different consumer staging hosts (Cart and Checkout). Only the Checkout path works for a line-item purchase.
- With manual capture, `COMPLETED` can still mean the payment is only authorized. The payment webhooks that would tell them apart are marked "Planned, not yet available".
- Bilt's Checkout Studio is simulated. It reports nothing to the host page and cannot be prefilled, so it cannot stand in for a test run. Its redirect field is cosmetic.
- The spec does not say whether the shared account is set up for our own line item titles or for a catalog lookup. Only the first live call shows it.

Member MCP:

- There is no public tool reference with schemas. The docs page names 7 tools and gives no input or output fields. The guide points to it as the "full tool reference".
- One all-or-nothing scope, `member:account:manage`. A display-only app must hold a token that could also book, cancel and freeze a card. There is no read-only scope.
- That scope is not listed in the authorization server's own metadata.
- No documented profile or points tool, so we cannot say which tool returns a points balance or a name. We pick a tool at run time only when its own annotations say it is read-only, so if Bilt's tools carry no annotations we pick nothing automatically.
- No sandbox or test member. Everything runs against a real production account.
- There is no way to give points to a cause. The docs say point transfers are not available, so Backed can only simulate giving.
- No documented MCP protocol version, no output schemas, and no webhooks or change notifications.
- The redirect URIs are locked to `localhost:45454` and `127.0.0.1:45454`, so a deployed demo cannot do a live sign-in.
