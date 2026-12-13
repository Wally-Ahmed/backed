# Backed: build status

Updated Sun 12/13, about 4:00 AM (Whop gate added).

## What works (checked)

The simulator path, end to end, in a real browser at 375 px and 1280 px (9 demo steps, all pass):

1. Discover: six seeded campaigns, "Demo data" and Bilt mode badges.
2. Connect (demo stub): returns as "Demo member" with a demo points balance.
3. Start a campaign: a goal over 50,000 points is blocked; a valid one shows "Pending review".
4. Reviewer view: six checks, Approve, the campaign appears on Discover.
5. Pantry campaign: 34,300 / 50,000 points, 49 supporters, $147 of $150 match used.
6. Give 100 points: 50th supporter, $3 unlocked, $150 of $150. A second gift gets no match.
7. Grocery bag through the demo checkout: +$2 added once; reopening the return link adds nothing.
8. Sponsor calculator: $250 cost, $30 profit, 12%, break-even 32; a higher match turns red.
9. Reset demo restores the seed.

Checks at 2:39 AM: `npm run typecheck` clean, `npm test` passes (449 tests), `npm run build` passes.
An independent review found no blocker; six findings were fixed with tests.

A second review, of the Bilt legs, found one major issue and two others. All three are fixed, with tests:

- A member signed in with a real Bilt account now sees "(simulated)" on the give button and on the impact line, and the ledger note stays on the confirmation. Gifts are labeled, not capped: the app stores no real balance.
- The sign-in `state` is the single-use nonce alone. The demo session id no longer appears in Bilt's authorize URL.
- A Member MCP tool is picked automatically only when its own annotation says `readOnlyHint: true` and it passes the deny list. The deny list is longer. One sign-in can send at most 7 requests to the MCP server.

Also fixed: the "Demo stub sign-in" note no longer shows before the page knows which sign-in it has. The give panel now starts on 100 points, not 500.

After these fixes the simulator path was clicked again in a real browser at about 2:45 AM: Connect as the demo member, give 100 points (50th supporter, $3 unlocked, $150 of $150, no "simulated" wording), buy the bag through the demo checkout (+$2), reopen the return link (nothing added twice). All passed. Steps 3, 4, 8 and 9 were not clicked again; the last commit did not touch them.

## Bilt, live

- Real Bilt Checkout on staging (`npm run dev:bilt:staging`). Verified live: token, create a session, read a session, and one real purchase end to end, at about 2:55 AM on `localhost:45454`.
  - Bilt's hosted staging page sits behind a "Protected Page" password wall. A person unlocked it first with the shared event password that an organizer posted in the hackathon Discord (#bilt-track). The track guide and the Checkout spec still do not mention the wall.
  - "Buy the bag, $12" opened the hosted page. It asked for a phone number and "Continue as guest" was chosen. The total was $12.00. The test Visa from the spec was used, so no real money moved.
  - The card fields sit in an iframe that drops characters when they are typed fast. The number has to be entered key by key. This matters for automated tests and for password managers or paste.
  - Back in the app: "+$2 sponsor contribution added". After a reload the campaign shows "Plus $2 from grocery purchases" and nothing was added twice. The sponsor match meter did not change ($147 of $150 used in that session).
  - Confirmed by the server reading the checkout session (the poll path). The stored demo session shows one staging checkout, status paid, credited once, 1,200 cents, and one $2 sponsor contribution tied to it. No webhook was received, as expected on the shared credentials. The dev server log prints no checkout lines, so the confirmation comes from the stored session, not the log.
  - The purchase was made in a session that was also signed in with a real Bilt account through the Member MCP. The checkout itself was a guest checkout.
- "Sign in with Bilt" through the Member MCP on `localhost:45454` (`npm run dev:bilt`) works end to end. Run once with a real account at about 2:45 AM on `localhost:45454`: Bilt showed its consent screen, Allow was pressed, and no code or password was asked for. The app came back signed in, showing an offers count as the one live field. The server log (fixed codes only) reads `source=offers; a=declined b=no_given_name c=ok`: one tool that Bilt annotates as read-only was picked and called and answered with a declined result, the tokens carried no first name, and `get_offers` then gave the count. The log does not name the first tool (that needs `BILT_MCP_DEBUG=1`). The give button read "Give 100 points (simulated)". Nobody pressed it in that run, so the live confirmation wording is checked by its render test only.
- `.env` values are set and checked by name only (`npm run env:set`, `npm run env:check`), and the dev server loads `.env`.

The simulator stays the labeled fallback and the default (`npm run dev`).

## Whop: Backed Partners gate (branch whop-gate, about 4:00 AM)

- The Sponsor view is gated by one server-side Whop access check (`whop-access` function). Non-members see a $29/mo "Backed Partners" upsell with the Whop checkout link; members see the calculator. See docs/WHOP.md.
- Fail open: with no `WHOP_API_KEY` the calculator shows as before. A Whop error, timeout or bad key also leaves it open.
- Demo: `/sponsor?whop=demo` (no key) shows the upsell labeled "Whop sandbox/demo", and "Simulate membership" unlocks the calculator. Both were clicked in a real browser on localhost:5274.
- Real key (Read-only preset), about 4:05 AM on localhost:5274: the owner `wallydev` unlocks the calculator (`admin`), a real non-member (`whop`) gets the upsell, and an unknown username gets the upsell with "no user". With a fake key, Whop answers 401 and the calculator stays open. Not checked: a paying customer, and the deployed site (no Netlify env vars set). See docs/WHOP.md.
- Checks: typecheck clean, 473 tests pass (24 new), build passes. While the first answer loads (at most 1.5 s), the page shows the title only, so the paid calculator never flashes.

## Open review items (minor, not fixed)

- On the `127.0.0.1:45454` origin the checkout return URLs are dropped, because Bilt accepts `http://localhost` only. Use `localhost`.
- A webhook-recorded "paid" is matched on our order id but not on amount and currency. We expect no webhooks on the shared credentials; the session read does check both.
- The Member MCP request limit is per sign-in. There is no process-wide throttle.
- The phone layout edits from the last polish pass are covered by no test. Checked by eye at 375 px at about 2:42 AM: the three Discover steps stack and keep their text, the calculator summary sticks to the top and covers no input, and neither page scrolls sideways. The skip link was not checked.

## How to run

```
npm install
npm run dev      # http://localhost:5273, simulator
npm test
```

## Not verified

- Anything on Netlify (not deployed).
- Webhooks from Bilt.
- A points-funded purchase.
- A member (non-guest) checkout.

## Known limits

- On Netlify, two overlapping requests for one demo session that land on different function instances are last-write-wins. Stored numbers stay consistent; a change could be lost on a double tap.
- Bilt's published specs define no member sign-in. Sign-in uses the Member MCP values from Bilt's hackathon guide and works only on `localhost:45454`.
