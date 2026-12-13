# Fact-check: backed-demo-plain-0524.mp4 (2:52.07)

Leg F, independent review, Sun 12/13 about 5:30 AM. Reviewed the frozen cut, script/beats.json, script/broll.json, out/youtube.txt and the audio.
Method: one frame every 2 s (86 frames, contact sheets), full-size stills for footnotes and small app text, whisper transcript of the audio (`check.py --transcript`), caption text compared with narration per beat.

Sources: S = STATUS.md, T = TALLY-ANSWERS.md line 41, W = docs/WHOP.md, P = PROJECT-DRAFT.md, F = video/PLAN.md "Fact rules".

## Verdict

No BLOCKER found: no false number, no unlabeled simulator clip, no claim that points or money moved, no paying Whop customer, no Bilt endorsement, no personal data seen.
Three MAJOR issues: a match-meter continuity contradiction (b08 to b09/b10), the unqualified "Whop access check: live" on the close card next to the public URL, and the live Whop non-member result being covered by the footnote and caption plates.

## Findings (severity order)

| # | Sev | Time | What is on screen / heard | Source says | Fix (one line) |
|---|---|---|---|---|---|
| 1 | MAJOR | 1:21-1:35 then 1:37-1:41, 1:44 | b08 says the 50th supporter unlocks the last $3, "150 of 150". Then the b09 bag clip shows the sponsor card "$147 of $150 used, $3 left, 1 match left for new supporters", and b10's Discover shows the pantry still at 34,300 pts / 49 supporters. | S steps 6-7 (inference, not stated in the manifest: c_bag and c_funded appear to have been captured from the seed state, before or without the give). | Re-capture c_bag (and c_funded's Discover pass) after the give, or crop/scroll so the match card and pantry card are not in frame. |
| 2 | MAJOR | 2:39-2:52 | Close card REAL column: "Whop access check: live" with no place, while the two Bilt lines say "verified once on localhost, not shown"; the next card shows "backed-bilt.netlify.app / Public demo, demo mode". A viewer can read the public site as doing the live Whop check. (Main agent's check 1.) | W "Not verified: The deployed site. No Netlify env vars are set, so the gate is off there and only /sponsor?whop=demo shows it." F: Whop deployed-site gate not checked. | Change to "Whop access check: live on localhost (owner + one non-member); public demo: demo mode". |
| 3 | MAJOR | 2:21-2:25 | The live non-member result line "That Whop account has no active Backed Partners membership yet." and the "We ask Whop, on our server..." line are under the b13 footnote plate and the caption plate; only a fragment is readable. The one piece of evidence that the check is live is hidden. | W live table: whop gives upsell / not_member. | Move the footnote to the top of the frame for b13 (or shift/zoom the clip) so the result line is clear for at least 1.5 s. |
| 4 | MINOR | 0:36-0:46 | b04 "Software and people, in one service" with a "People: review every campaign, pair a local sponsor" band and no badge; the footnote "Review and sponsor pairing are part of the service design." appears only around 0:45, the last ~4 s of the beat. Narration says "By design". Could be read as a staffed team today. | F: no turnaround stated (none is); T: "Backed reviews every campaign before it goes live" is described as production design. | Show the footnote (or a "SERVICE DESIGN" badge) from the start of b04. |
| 5 | MINOR | 1:53-1:58 | b11 opens on b-roll under "every Rent Day, members back..." with only the ILLUSTRATIVE badge; the VISION badge comes in at ~1:58. Then two VISION badges show at once (overlay top-left and scene top-right). | F: Rent Day labeled "Vision". Narration does say "That part is our vision, not built." | Put VISION on the b-roll too, and drop one of the two VISION badges on the motion scene. |
| 6 | MINOR | 1:08-1:21 | b07 narration and caption give "$147 of a $150 match used", but the sponsor-match amount is never on screen in b07 (b-roll for the first 3 s, then the card is cut off below the fold). | S step 5: $147 of $150. | Scroll the pantry clip so the "$147 of $150 used" line is visible while it is spoken. |
| 7 | MINOR (likely intended) | 1:01-1:03 | b06 motion: the 50th dot fills and the "+$3" chip flies in while the amount still reads $147 for about half a second; frames before and after are consistent. A transition, probably deliberate. | S step 6. | Optional: tick the amount as the chip lands. |
| 8 | MINOR | 1:44-1:53 | b10 footnote plate "Funds used proof is seeded." sits on the organizer row and hides the "Vetted · fictional" tags next to "Gideon Marchetti-Hale". DEMO DATA badge is on, so it is still labeled. | Fictional names must read as fictional. | Move the footnote off the organizer row. |
| 9 | MINOR | various | Footnote plates cover app text: b03 covers the "Send for review" button; b08 covers the "Bleecker Market adds $3 for every new supporter" heading; b12 covers a slider label and the cost bar. | - | Place footnotes in the dark margin above or below the app frame. |
| 10 | MINOR | 0:12, 0:43, 1:00, 1:45, 2:17, 2:32 | Caption chunks wrap with one orphan word on line 2 ("Points.", "sponsor.", "cap.", "data.", "month.", "move.", "shown."). | - | Rebalance the two lines or split the chunk. |
| 11 | MINOR | out/youtube.txt | Accurate (demo data, simulated giving, AI voice), but says nothing about what was verified or that the public demo is demo mode, and has no "not affiliated with Bilt" line. | T, W. | Optional: add "Public demo (demo mode): backed-bilt.netlify.app. Independent hackathon project, not affiliated with or endorsed by Bilt." |

Main agent's named checks:
- (1) Public Netlify site performing a LIVE Whop check: narration, captions, footnotes and youtube.txt are clean (b13's footnote says "Not checked: ... the gate on the public demo"). The close card's unqualified "Whop access check: live", shown just before the public URL card, can imply it: finding #2. Rated MAJOR, not BLOCKER, because the line is true (live on localhost), b13 discloses the gap on screen, and the URL card says "demo mode". FIX BEFORE UPLOAD.
- (2) A POINTS-funded purchase implied as verified: not found. Every mention is "test card" (b09 footnote, b14 narration and close card); b14 says "no points move". Clean. Optional precision: b09 footnote could say "guest checkout" (S: "The checkout itself was a guest checkout").

## Claims table

| Beat / time | Claim (narration, caption, on-screen) | Status | Source |
|---|---|---|---|
| b01 0:00 | "more than 1 million Bilt Points in about five weeks", "to three national nonprofits"; on screen with "Source: Bilt Rewards newsroom, "The First Million"" | SUPPORTED, source on screen | P lines 67-71; T line 39; F line 55 |
| b01 | "People clearly want to give with their points. But nothing lets them give on their own block." | Opinion / pitch framing | T line 39 ("nothing lets them give to something on their own block") |
| b01 0:08 | B-roll NYC block at dusk | LABELED "ILLUSTRATIVE · AI-GENERATED"; no faces, no readable signage | broll.json br1 |
| b02 0:12 | "Members start campaigns, Backed reviews them, and neighbors back them. Everything here is labeled demo data." | LABELED: DEMO DATA badge + "Campaigns, organizers and sponsors are fictional."; app shows "Demo data" and "Bilt: demo stub, not connected to Bilt" pills | S step 1 |
| b02 | Six campaign cards | SUPPORTED | S step 1 ("six seeded campaigns") |
| b03 0:25 | "connects Bilt, here through the labeled demo sign-in"; app "Demo stub sign-in ... This is not Bilt" | LABELED (DEMO DATA + footnote "Real Bilt Member MCP sign-in verified once on localhost, not shown.") | S step 2; S "Bilt, live" |
| b03 | "A goal over 50,000 points is blocked" (75000 entered, "Campaigns are capped at 50,000 points") | SUPPORTED | S step 3 |
| b03 | "A valid one shows pending review. Nothing is live yet." (12,000-point Hot Cocoa Night, Pending review) | SUPPORTED | S step 3 |
| b04 0:36 | "Backed reviews every campaign before it goes live, and pairs it with a local sponsor"; "Review: six checks" | LABELED "By design" + footnote (late, finding #4) | T line 39; P |
| b05 0:49 | "Approve stays locked until all six checks are ticked. We approve, and the campaign appears on Discover." | SUPPORTED, DEMO DATA + "Reviewer view in the demo simulator." | S step 4 |
| b06 0:58 | "Each new supporter unlocks a fixed dollar match ... up to a cap"; footnote "Demo: 49 supporters, $147 of $150. 50th supporter: +$3, $150 of $150" | SUPPORTED, DEMO DATA badge | S steps 5-6 |
| b07 1:08 | "34,300 of 50,000 points, 49 supporters, and $147 of a $150 match used" | SUPPORTED, DEMO DATA; $147 not visible (finding #6) | S step 5 |
| b07 1:08 | B-roll hands stocking cans | LABELED ILLUSTRATIVE · AI-GENERATED; hands only, blank cans | broll.json br2 |
| b08 1:21 | "We give 100 points. 50th supporter, last $3 unlock: 150 of 150. A second gift gets no match. Giving is simulated, no points leave any account." App: "+$3 unlocked, You're the 50th neighbor, The full $150 match is unlocked", then "Thanks for backing this again." | SUPPORTED, SIMULATED badge + "Giving is simulated. No points move." | S step 6; T line 41 |
| b09 1:36 | "buy a $12 holiday grocery bag from the sponsor. The campaign gets $2 more, once." App: "Demo stub checkout ... This is not Bilt's checkout", "+$2 sponsor contribution added", "This purchase was already counted ... added only once" | SUPPORTED, SIMULATED + footnote "Checkout shown: demo. One real Bilt staging purchase with the test card verified once, not shown. No real money moved." | S step 7; S "Bilt, live" |
| b09 | Match card shows "$147 of $150 used" after b08's $150 of $150 | PROBLEM (continuity, finding #1) | - |
| b09 1:36 | B-roll grocery storefront | LABELED ILLUSTRATIVE · AI-GENERATED; signs blurred, unreadable; no faces | broll.json br3 |
| b10 1:44 | "A funded campaign shows where the money went. This proof is seeded demo data. In the design, the organizer posts it" | LABELED (DEMO DATA + "Funds used proof is seeded.") | P section 0 |
| b11 1:53 | "every Rent Day, members back their block's campaigns ... our vision, not built"; "Vision. Not built." | LABELED VISION (late on the b-roll, finding #5) | F line 51; P |
| b11 | B-roll neighbors from behind with paper bags | LABELED ILLUSTRATIVE · AI-GENERATED; faces not visible | broll.json br4 |
| b12 2:02 | "$250 sponsorship leaves $30 of profit, a 12 percent return, and break-even at 32 purchases. Raise the match too far, and it turns red." App: $250 / $30 / 12% / 32 purchases; at $5: $350, -$70, -20%, 44 purchases, red, "Unprofitable at this match" | SUPPORTED, ILLUSTRATIVE badge + "Illustrative assumptions." + app badge | S step 8 |
| b13 2:17 | "Backed Partners on Whop, at $29 a month"; "Join Backed Partners on Whop, $29/mo" | SUPPORTED | W "What it does" |
| b13 | "This access check is live: a real non-member gets the upsell, and the owner account unlocks it." Typed "whop", then "wallydev"; "Backed Partners member · Checked with Whop" | SUPPORTED, LIVE WHOP CHECK badge + "Checked: owner account and a non-member. Not checked: a paying customer, or the gate on the public demo." Clip ran on localhost:45454 with the real key (manifest) | W live tables; F line 54 |
| b13 | Header pill "Bilt Checkout staging, no real charge. Sign-in: live Bilt Member MCP" | Accepted per brief (the 45454 server's real mode); nothing around it says a purchase happens here | S "Bilt, live" |
| b14 2:29 | "Campaigns, sponsors and points here are fictional or simulated, and no points move." | SUPPORTED | T line 41 |
| b14 | "A real Bilt sign-in and a test-card staging purchase were verified once, not shown." Card: "Bilt sign-in (Member MCP): verified once on localhost, not shown"; "Bilt staging checkout, test card: verified once, not shown" | SUPPORTED | S "Bilt, live"; T line 41 |
| b14 | Card "Whop access check: live" | SUPPORTED on localhost only; PROBLEM as worded (finding #2) | W |
| b14 | "Settlement and payouts are proposed, to confirm with Bilt." PROPOSED tag | LABELED | F line 51; P "Open to confirm with Bilt" |
| b14 2:46 | "Public demo, demo mode, at backed-bilt.netlify.app"; card shows the same + "eeg/hack @ Bilt HQ" + "Narration: AI-generated voice." | SUPPORTED (brief: accepted wording) | brief; F line 56 |
| b02, b07, b10 app copy | Discover hero "It gets funded: The money goes to the named payee, and the organizer shows what it bought"; "PAID TO Bleecker Market" / "Sullivan Kitchen"; "Funds used: 40 hot dinners for 14 nights ... (demo proof line)"; "Vetted" tags | LABELED (DEMO DATA badge on every frame; product copy of the design, not a claim that payouts run; b14 says settlement and payouts are proposed) | T line 39; P |
| youtube.txt | Title, description: demo data, giving simulated, AI voice | SUPPORTED | T; finding #11 optional |

Not found anywhere: a review turnaround time, a staffed review team stated as existing, a paying Whop customer, points or money moving, settlement/payouts stated as built (the app copy in the row above is under DEMO DATA), Bilt partnership or endorsement, Bilt logo or card. The narrator says "we" throughout and never names Wally.

Footnotes read at full size: b01 source line (at 640 px, legible), b02, b03, b04, b05, b06, b08, b09, b10, b11, b12, b13 and the close card's small lines; all present, correct for the clip under them and legible. B-roll: all four shots seen at full size: no faces (people from behind or hands only), no readable signage or brands.

Personal data: none seen in the 86 sampled frames plus the full-size stills. Names on screen: Marisol Quade and Gideon Marchetti-Hale (fictional, tagged "fictional" in the app), the typed Whop usernames "whop" and "wallydev" (expected), demo points balance 12,400 (labeled demo). Frames between the 2 s samples were not all inspected.

Captions: every beat's caption chunks match the narration word for word (digits as "$147"-style where spoken as dollars), checked by script. No spelling errors seen.

## Rework script check (story-first beats.json, 15 beats; text only, about 5:45 AM)

I read script/beats.json, script/broll.json, and the badge logic in edit/build.py (lines 899-940). When a picture has its own badge, that badge replaces the beat badge. B-roll always gets "ILLUSTRATIVE · AI-GENERATED" plus the beat badge. Motion scenes draw only their own on-screen labels. Sources are the same as above. Nothing was rendered or watched.

Verdict: no false claim. Two required one-line fixes; the rest is optional.

| Beat | Status | Notes, and the exact replacement where needed |
|---|---|---|
| b01 | PASS | General statement. The b-roll carries the AI badge. |
| b02 | PASS | "more than 1 million Bilt Points in about five weeks, to three national nonprofits" matches P lines 67-71 word for word. The source line is in onscreen. |
| b03 | PASS | Opinion framing ("no simple way"). B-roll carries the AI badge. |
| b04-b05 | PASS | "Here is an example" is said, and EXAMPLE STORY · FICTIONAL plus the AI badge are on screen. Every shot keeps Marisol seen from behind or hands only. Not checked: whether a real business named "Christopher Street Pantry" or "Bleecker Market" exists (both use real West Village street names). The on-screen labels cover it, but a 1-minute web check is optional. |
| b06 | PASS | "Backed reviews every campaign before it goes live" is the service design (T line 39). The reviewer screen is built and labeled DEMO DATA. No staff, no turnaround time, and nothing says points are transferred. |
| b07 | PASS | "back it with Bilt Points they already earned" is inside the example. The c_discover picture shows DEMO DATA and the app shows "fictional sponsor". |
| b08 | PASS | 49 supporters and "$147 of $150" match S step 5. The beat badge is DEMO DATA, which also labels the story line. |
| b09 | PASS | "gives 100 points ... 50th supporter ... last 3 dollars of the grocer's 150 dollar match" matches S step 6. SIMULATED is on both pictures, and the footnote "Giving is simulated. No points move." is on the capture. |
| b10 | PASS | The onscreen example_badge is EXAMPLE STORY · FICTIONAL, the numbers match S, and the br4 b-roll carries AI + EXAMPLE STORY. |
| b11 | PASS, one OPTIONAL | Inside EXAMPLE STORY, and nothing says points buy groceries or money moved. The weak spot is continuity: b08's demo screen shows the pantry at 34,300 of 50,000, and per T, funds release "once its milestone is met". OPTIONAL: "Days later the goal is met. The bags come in, the shelves fill, and Marisol's pantry is ready for the holidays." |
| b12 | OPTIONAL | As an example outcome under the badge it is acceptable. But b13 then moves to the real calculator, so it reads as a general promise. OPTIONAL: "The grocer can gain too. Neighbors may walk in because they saw it backing the block." |
| b13 | REQUIRED (1 word) | "And sponsors can check that it pays off, ..." takes the payoff as given, yet the same calculator turns red at a higher match (S step 8). REPLACE: "And sponsors can check whether it pays off, with a calculator that comes with a Backed Partners membership on Whop." OPTIONAL note: "Calculator: illustrative assumptions. Whop check run live on localhost; a paying customer and the public demo's gate were not checked." Nothing says the public site does a live Whop check. |
| b14 | PASS | VISION badge plus "Vision. Not built." in onscreen. "A few taps, and the pantry ... is full again" is inside the vision. |
| b15 spoken | REQUIRED (check) | "...and the details are in our docs and repo." This is true only if the repo is public when the video is seen. TALLY-ANSWERS Decision A: github.com/Wally-Ahmed/backed is still private. If it stays private, REPLACE: "...giving is simulated, and the details are in our project write-up." Make the same change to the card's "Details in the docs and repo". |
| b15 card | PASS | Each line is checked against its source: staging purchase with the test card, verified once on localhost:45454 (S); Member MCP sign-in verified once on localhost (S); Whop check live on localhost (W); simulated items (T); settlement and payouts proposed (F); "Public demo, demo mode"; AI narration and AI footage both disclosed. No points-funded purchase is implied anywhere. OPTIONAL: "...staging guest checkout with the test card..." (S: guest checkout). |

Points-funded purchase or money moved: not implied in any beat. Public Netlify site doing a live Whop check: not implied. The first film's MAJOR #1 (c_bag showing $147 after the give) no longer applies, because c_bag and c_funded are no longer used.
