# Backed: 3-minute demo script

Target: 2:50 spoken, 3:00 on the clock. About 410 spoken words on the main path, at about 2.4 words a second. The two optional inserts replace lines of about the same length, so the word count stays close. Real sign-in and a real payment take more time on screen than the words do, see the checklist.

Everything here follows the verified simulator path in `STATUS.md`. A line that says something `STATUS.md` or `README.md` does not list as verified is marked OPTIONAL and comes with a fallback line that is true if it was not verified.

## Before you record

- [ ] `npm install` is done and `npm run dev` is running. Open `http://localhost:5273` (not `127.0.0.1`).
- [ ] Only if you will speak OPTIONAL insert A (real sign-in): use `npm run dev:bilt` and open `http://localhost:45454` instead. The live sign-in works on that origin only. `npm run dev:bilt:staging` runs insert A and insert B together on 45454.
- [ ] Only if you will speak insert B (real staging purchase, VERIFIED at about 2:55 AM): use `npm run dev:bilt:staging` on `http://localhost:45454`. `.env` has the staging values (`npm run env:check` shows names only) and the server was restarted after changing it. The hosted page sits behind a "Protected Page" password wall. Unlock it first, in this same browser, with the shared event password from the hackathon Discord (#bilt-track). The launch code is single use and lasts 5 minutes, so press "Buy the bag" only when you are ready. On the hosted page, choose "Continue as guest" when it asks for a phone number. Type the test Visa key by key, because the card iframe drops characters typed fast. No real money moves.
- [ ] In our one real sign-in Bilt showed only a consent screen, because the browser was already signed in to bilt.com. In a browser that is not signed in, expect a phone number and a one-time code first (not seen by us). A real checkout means typing a card, slowly, key by key. Do both off camera first (sign in, or unlock the wall and reach the pay page) and cut the waiting in the edit.
- [ ] Keep the phone number, the one-time code, the card and any member field you do not want shown out of frame. If a live field shows on the page, check it before you publish the video.
- [ ] Press "Reset demo" in the header (it asks to confirm, and it signs the member out), then reload. Check that the pantry campaign reads 34,300 of 50,000 points and $147 of $150.
- [ ] Browser at 1280 px wide, zoom 100%. Bookmarks bar and extensions hidden. Notifications off.
- [ ] Tabs, in this order: (1) Backed Discover, (2) for insert B only, Bilt's staging checkout page after it is unlocked. Close everything else.
- [ ] Do one dry run of the whole path, then press "Reset demo" again before the real take.
- [ ] Rehearse insert A as a live member once if you plan to use it. The verified path used the demo member, so check that the pantry numbers still read the same as a live member. If they differ, record the sign-in beat on its own and do the rest as the demo member.
- [ ] Both inserts are marked verified in `STATUS.md`. Speak one only if you actually ran it on the take. If you did not, say its fallback line.

## The beats

### 1. The problem (0:00 to 0:15)

- Screen: Discover, the six campaigns, the "Demo data" badge in the header.
- Click: nothing.
- Say: "Bilt members gave more than a million points in about five weeks, to three national nonprofits. People clearly want to give with their points. But nothing lets them give to something on their own block. So we built Backed."

### 2. What it is (0:15 to 0:30)

- Screen: Discover, slowly scroll the six cards.
- Click: nothing.
- Say: "Backed is crowdfunding for your own neighborhood, paid in Bilt Points. A member starts a campaign, we review it, and neighbors back it. Each new supporter unlocks a fixed match from a local sponsor, up to a cap. Everything here is labeled demo data."

### 3. Connect and start a campaign (0:30 to 0:58)

- Screen: "Start a campaign", the connect prompt, the stub sign-in page, then the form.
- Click: "Start a campaign". "Connect your Bilt account". On the sign-in page, "Continue as Demo member". In the form, type a number over 50,000 in "Goal in points" and click "Send for review". Read the block message. Change it to a valid goal, fill the other fields, click "Send for review" again. It shows "Pending review".
- Say (fallback, true if insert A is not verified): "To start one, we connect Bilt. In this run it is the labeled demo stub, so no real account is involved. First I try a goal over 50,000 points, and it is blocked. Now I enter a valid goal and submit. It shows pending review, and nothing is live yet."
- Insert A is VERIFIED (real sign-in at about 2:45 AM, see `STATUS.md`). It works end to end: real Bilt sign-in through the Member MCP. Bilt showed a consent screen with an Allow button and asked for no code. You may say this instead of the first two sentences above: "To start one, we sign in with Bilt, through the real Member MCP. The page shows one live field, a count of my offers. We never call a tool that can change the account." Then continue with "First I try a goal over 50,000 points..." as above. If the sign-in only said "signed in" and showed no field, change the middle sentence to "The page shows that we signed in." On screen, the real sign-in and consent screens at bilt.com replace the "Continue as Demo member" step.

### 4. Review (0:58 to 1:12)

- Screen: Reviewer view with the six checks.
- Click: "Reviewer view". Open the new campaign. Tick all six checks. Click "Approve". Click Discover and point at the new card.
- Say: "Nothing goes live without review. The reviewer has six checks, and Approve stays locked until all six are ticked. I tick them, approve, and the campaign shows up on Discover."

### 5. Give points (1:12 to 1:50)

- Screen: "Stock the Christopher Street Pantry for the Holidays". Show 34,300 of 50,000 points, 49 supporters, $147 of $150.
- Click: the "Give 100 points" button. After the confirmation, optionally click it once more to show the second gift gets no match.
- Say: "Here is the pantry campaign on Christopher Street. It is at 34,300 of 50,000 points, with 49 supporters, and the sponsor has used 147 dollars of a 150 dollar match. I give 100 points. I am the fiftieth supporter, so three more dollars unlock, and the match reads 150 of 150. A second gift gets no match, so the sponsor never goes over the cap. Points are never cashed out or moved between members."
- If insert A was used, the button reads "Give 100 points (simulated)" (seen in the real run; the confirmation after pressing it was not, so rehearse it once). After the confirmation, show the note on screen and say: "Because this is a real Bilt account, giving stays simulated, and the app says so. No points leave the account." Drop the last sentence of the line above to keep the time.

### 6. The grocery bag (1:50 to 2:15)

- Screen: the "Buy the bag, $12" button, then the checkout page, then back to the campaign.
- Click: "Buy the bag, $12". On the demo checkout page, click "Complete test purchase". Back on the campaign, point at the +$2. Optionally open the return link again to show nothing is added twice.
- Say (fallback, true if you do not run insert B on the take): "A backer can also buy a 12 dollar holiday grocery bag from the sponsor. In this run it is the demo checkout, so there is no payment. The purchase gives nothing back, like a donation, and the campaign gets two dollars from the sponsor, once. If I open the return link again, nothing is added a second time."
- Insert B is VERIFIED (real staging purchase at about 2:55 AM, see `STATUS.md`). It works end to end: Bilt's hosted staging page, a guest checkout, the test Visa, and the +$2 credited once. You may say this instead of everything after the first sentence above: "This one goes through Bilt Checkout on staging, with Bilt's test card, and no real charge. We confirm by reading the checkout session on the server, never from the browser. The campaign gets two dollars from the sponsor, once." On screen, Bilt's hosted page replaces the demo checkout page. The wall must be unlocked in that browser first, choose "Continue as guest", and type the card key by key. Do it off camera and cut the wait in the edit.

### 7. The sponsor view (2:15 to 2:40)

- Screen: Sponsor view with the calculator.
- Click: "Sponsor view". Point at the tiles "Total sponsor cost", "Incremental profit", "Return on sponsorship" and "Break-even". Then raise the "Match per new supporter" input (or its slider) until the result turns red.
- Say: "A sponsor has to see the numbers work. These are illustrative assumptions. A 250 dollar sponsorship cost leaves 30 dollars of profit, a 12 percent return, and break-even at 32 purchases. These move with the match, the supporter cap, and the average ticket. If I raise the match too far, the result turns red."

### 8. Reset (2:40 to 2:45)

- Screen: header.
- Click: "Reset demo", then confirm.
- Say: "Reset demo puts everything back, for this browser only."

### 9. Close (2:45 to 3:00)

- Screen: Discover, back at the seed.
- Click: nothing.
- Say (base close, true on the verified path): "The bag purchase is built on Bilt Checkout, and sign-in on the Member MCP. We created a real checkout session on staging. What you saw is a simulator. The campaigns, sponsors and points are fictional or simulated, and the sign-in and checkout are labeled stubs."
- If you ran insert A, change "and sign-in on the Member MCP" to "and sign-in on the Member MCP, which we ran with a real account on localhost". Say "localhost" because the guide allows only two redirect URIs for this client, both on port 45454.
- If you ran insert B, change "We created a real checkout session on staging." to "We paid a real staging checkout with the test card."
- Last clause: if you ran only A, change it to "and the checkout is a labeled stub". If you ran only B, change it to "and the sign-in is a labeled stub". If you ran both, leave the clause out.
- Close for both inserts (both verified, use this when you ran A and B on the take): "The bag purchase is built on Bilt Checkout, and sign-in on the Member MCP, which we ran with a real account on localhost. We paid a real staging checkout with the test card. The campaigns, sponsors and points are fictional or simulated, and giving is labeled as simulated."

- Do not claim a deployed site. Nothing has been deployed.

## Word count

The main path with the fallback lines is 403 spoken words (the "Say" lines of beats 1 to 9, counted by splitting on spaces). Insert A adds about 7 words. Insert B replaces 44 words with 39, so it is 5 words shorter. The close for both inserts is 48 words against 45 in the base close, so it adds 3. No spoken line on the main path was changed on 12/13 at 2:56 AM, so the main path count stays 403. Re-count after any edit.

## What is simulated, in one place (for the close and for questions)

- Campaigns, organizers and sponsors are fictional.
- Donated points and the ledger are simulated and kept per browser. No points move, even for a member signed in with a real Bilt account.
- Bilt sign-in and checkout are labeled stubs unless you ran insert A or B.
- The "Funds used" proof on the funded campaign is seeded. The calculator uses illustrative assumptions.
- Bilt does not offer a way to give points to a cause (its docs say point transfers are not available), so giving can only be simulated.
