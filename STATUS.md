# Backed: build status

Updated Sun 12/13, 1:25 AM.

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

Checks: `npm run typecheck` clean, `npm test` passes (313 tests), `npm run build` passes.
An independent review found no blocker; six findings were fixed with tests.

## In progress

- Real Bilt Checkout on staging with the hackathon credentials (first live test purchase).
- "Sign in with Bilt" through the Member MCP on `localhost:45454`, reading one member field.
- A script to set `.env` values without printing them, and `.env` loading for the dev server.

The simulator stays the labeled fallback.

## How to run

```
npm install
npm run dev      # http://localhost:5273, simulator
npm test
```

## Not verified

- Anything on Netlify (not deployed).
- The staging checkout against Bilt, and the Member MCP sign-in (both being built now).

## Known limits

- On Netlify, two overlapping requests for one demo session that land on different function instances are last-write-wins. Stored numbers stay consistent; a change could be lost on a double tap.
- Bilt's published specs define no member sign-in. Sign-in uses the Member MCP values from Bilt's hackathon guide and works only on `localhost:45454`.
