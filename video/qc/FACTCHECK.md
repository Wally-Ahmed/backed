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

## Story cut 2 check (out/backed-demo-story-cut2-0613.mp4, 2:37.47; about 6:20 AM)

Method: one frame every 2 s (79 frames, contact sheets), half-second frames through the match scene (1:33-1:39), full-size stills at 0:02, 0:05, 0:38, 1:02.5, 1:07, 1:20, 1:26, 1:58 and 2:05, and whisper timestamps for the beat boundaries. Sources: STATUS.md, docs/WHOP.md, TALLY-ANSWERS.md, PROJECT-DRAFT.md. The repo github.com/Wally-Ahmed/backed is now PUBLIC (`gh repo view`, 6:16 AM), so "details are in our docs and repo" holds.

Counts: 0 BLOCKER, 2 MAJOR, 9 MINOR.

| # | Sev | Time | What is on screen or heard | Source / rule | Exact fix |
|---|---|---|---|---|---|
| 1 | MAJOR | 1:01.6-1:04.7 (b07, shot s13) | Under "Neighbors back it with Bilt Points they already earned.", the AI shot shows the mustard-coat woman (Marisol's look) tapping a card on a store payment terminal at the grocer. It reads as paying with a card, or Bilt Points, at a store. The film never does that: giving is simulated in-app, and the one verified purchase was a guest checkout with the test card, off camera. Check (d) says nothing may imply a points-funded purchase. The organizer paying is also off-story. | STATUS "Not verified: A points-funded purchase"; TALLY line 41 | Replace s13 under this sentence with s07 (gloved hands tapping a phone on a stoop) or the c_discover insert. Do not show a card, a terminal or the organizer paying. |
| 2 | MAJOR (known) | 1:24-1:32 (b09 c_give insert) | The footnote "Giving is simulated. No points move." sits under the two-line caption plate and is mostly hidden; only the top half of the letters shows. The SIMULATED badge is on. | rule (c) | Put the b09 note in the top margin (as in b13), or raise the card so the note clears the caption. Confirm in cut 3 with a full-size still at about 1:26. |
| 3 | MINOR | 0:59-1:01 and 2:02-2:04 (dissolves from AI shots into app inserts) | While an AI shot is the weaker half of a dissolve, its "ILLUSTRATIVE · AI-GENERATED" badge is off. Only the incoming badge (DEMO DATA, ILLUSTRATIVE) shows, while the AI picture is still visibly there. edit/build.py draws the b-roll badge only when b-roll is dominant (w < 0.5 / w >= 0.5). | rule (a): AI badge for the whole time, dissolves included | In render_segment_visuals, draw BROLL_BADGE whenever any active track in the blend is b-roll (t1.kind == "broll" or t2.kind == "broll"). |
| 4 | MINOR | 1:46-1:50 (b11, shot br2) | Under "Marisol's pantry is ready for the holidays", the old br2 shot shows black-sleeved hands placing two cans on a nearly empty shelf. That is the opposite of "ready", and they are not Marisol's mustard cuffs. | story continuity | Swap br2 for s09 (full shelves, mustard cuffs) for this line, or move br2 before "the bags come in". |
| 5 | MINOR | 1:19-1:22 (b09, shot s07) | Blurry garbled lettering on the green grocery awning, top right. It is unreadable but draws the eye. | rule: no readable or garbled signage | Crop or reframe s07 to drop the awning text, or blur that patch. |
| 6 | MINOR | 0:58-1:00 (b06 reviewer insert) | App copy "Every campaign is checked by hand before it goes live on Discover." can read as a staffed review team today. "Demo toggle, not real roles." and DEMO DATA are on screen, and no turnaround time is given. | rule (h) | Optional: crop the insert to the "Approved and published" panel, or accept it under DEMO DATA. |
| 7 | MINOR | 2:35-2:37 (closing card) | "github.com/Wally-Ahmed/backed" puts the owner's name on screen. The narrator never claims to be him. | rule (h) "no personal names on screen" as written | Owner's call: keep (normal for a hackathon submission) or show "Details in the docs and repo" without the URL. |
| 8 | MINOR | 0:02-0:06 (b01) | The picture leads the words: the clothing-drive shot is on screen while "We chip in for the school fundraiser" is still spoken and captioned. A wrapped crayon at 0:02 has a tiny garbled label (not readable). | sync | Hold the jar shot until about 0:06.5 (whisper: "clothing drive" starts at 0:06.52). |
| 9 | MINOR | 0:54 (b06) and 0:14 (b02) | Whisper hears "a goal in point" twice (full run and an isolated re-run), so the final "s" may be clipped. It hears "build points" once at 0:14 (elsewhere "built", the right pronunciation of Bilt). | voice | Listen at 0:53-0:55 and 0:14-0:16; re-voice b06's last word if the "s" is missing. |
| 10 | MINOR | 0:12 (b02) | The first ~1.5 s of the 1M-points scene shows the headline without the source line. It is on screen from about 0:14 to the end of the beat. | rule (e) | Optional: fade the source line in with the headline. |
| 11 | MINOR | 2:10-2:16 (b14) | VISION badge from the first frame; "Vision. Not built." appears from about 2:16. | rule (f), met by the badge | None needed; optional earlier footnote. |

Checks passed:
- (a) Every AI shot sampled carries "ILLUSTRATIVE · AI-GENERATED" while dominant (b01, b03, b04, b05, b06, b07, b09, b10, b11, b12). The one gap is dissolves (#3).
- (b) Every Marisol, pantry and Bleecker Market picture carries EXAMPLE STORY · FICTIONAL (b04-b07, b10, b11, b12). App inserts carry DEMO DATA, and the app shows "Sponsor match · fictional sponsor".
- (d) The calculator has the ILLUSTRATIVE badge and the app's "Illustrative assumptions". The b13 note reads "Calculator: illustrative assumptions. Whop check run live on localhost; a paying customer and the public demo's gate were not checked." It is legible at full size, though small. LIVE WHOP CHECK sits on the localhost clip only. Nothing implies a paying customer or a live check on the Netlify site. The one points-funded implication is #1.
- (e) "more than 1 million Bilt Points in about five weeks, to three national nonprofits" matches PROJECT-DRAFT lines 67-71, and the source line is on screen.
- (f) The VISION badge is on for the whole of b14.
- (g) Closing card. REAL: "Bilt Checkout staging purchase with the test card and Bilt Member MCP sign-in, each verified once on localhost", "Whop access check run live on localhost". SIMULATED: "Campaigns, sponsors and points are fictional demo data", "Giving is simulated, no points move". PROPOSED: "Settlement and payouts, to confirm with Bilt". All match STATUS.md and WHOP.md in meaning. The Netlify line reads "backed-bilt.netlify.app · Public demo, demo mode". It ends with "Narration: AI-generated voice. Some footage: AI-generated, illustrative."
- (h) The narrator says "we"/"our" and never claims to be the owner. No review turnaround is promised (the app's "Campaigns run for 30 days" is campaign length). Settlement appears only as proposed, to confirm with Bilt.
- (i) Numbers are continuous. 1:12-1:18: 34,300 / 50,000, 49 supporters, "$147 of $150 used, $3 left". 1:24: "+$3 unlocked, You're the 50th neighbor, The full $150 match is unlocked". 1:28: "$150 of $150 used, Match complete". 1:32: 34,500 / 50,000, 50 supporters after the second gift ("Thanks for backing this again"). Match scene 1:33-1:39: $135, $138, $141, $144, $147, then "49 supporters: $147 of $150", then $150 and "50th supporter: +$3, $150 of $150". These are consistent; the scene is a recap counting up from 45.
- Faces in the AI shots (old man and child at 0:04-0:06, three walkers from behind, side profiles at 1:02) look natural; nothing uncanny in the sampled frames. Store and pantry shelves show small product labels that are not readable. No brands or logos seen.
- Captions match the narration word for word in all 15 beats (script check), and change with the speech at the whisper boundaries.

## Final check

### Step 1: release candidate scratchpad/sub/f1.mp4 (2:34.7), checked about 6:50 AM

Two shots were not judged, because the final drops them: the b09 phone-in-glove shot and the b11 dusk-street shot.

Method:
- One frame every 2 s (77 frames).
- Full-size stills at 0:00.5, 0:10.5, 0:31, 0:45.5, 1:25 and 1:50.
- Frames every 1/3 s across the dissolves at 0:04-0:08.

Result: 0 BLOCKER, 0 MAJOR, 3 MINOR.

| # | Sev | Time | Finding | Fix |
|---|---|---|---|---|
| 1 | MINOR | ~1:57-2:00 (b12) | s13 (Marisol taps a card at a store terminal) closes "Neighbors may walk in because they saw it backing the block." In this line it reads as ordinary shopping at the grocer, not a points purchase. But the shopper is the organizer. | End b12 on s06. |
| 2 | MINOR | ~0:30-0:33 (b04, AI p1) | On the left, a man in a brown coat stands facing the wall and does nothing. This is the "people doing nothing purposeful" case. | Crop off the left third, or trim to the bag handoff. |
| 3 | MINOR | ~0:44-0:48 (b05, stock) | A blue product box in the bag shows a partial word ("DON...") and the bag has small print. It is not clearly a brand. | Trim to frames where the bag is turned away, or accept. |

Checks passed:
- (a) AI badge, whole time on screen. Every AI shot carries "ILLUSTRATIVE · AI-GENERATED" for its full time, dissolves included. edit/build.py now sets `broll_on = t1.ai or t2.ai`. Real stock clips carry no AI badge.
- (b) Story labels. EXAMPLE STORY · FICTIONAL appears on every b04, b05 and b11 picture, stock and AI alike.
- (c) Brands. None readable. Generic words only: FOOD, FRAGILE, VOLUNTEER, AID, SPAGHETTI, and a SPEED BUMP road sign in the b03 street shot.
- (d) App cards and numbers. DEMO DATA, SIMULATED, ILLUSTRATIVE and LIVE WHOP CHECK are present. The b09 note "Giving is simulated. No points move." now sits top-right and is legible at full size. The b13 note is legible. Numbers run 34,300 / 50,000 → 49 supporters, $147 of $150 → +$3 → $150 of $150, Match complete. The match scene runs $135 → $147 → $150.
- (e) Closing card. Real / Simulated / Proposed lists are unchanged from story cut 2. Also shown: "backed-bilt.netlify.app · Public demo, demo mode", "github.com/Wally-Ahmed/backed", "eeg/hack @ Bilt HQ". The credits line "Narration: AI-generated voice. Some footage: AI-generated, illustrative. Stock footage: Pexels." fits on one line inside the frame.
- (f) No team member is named. The owner's GitHub handle is in the repo URL, as accepted after cut 2.
- (g) Captions follow the narration and nothing covers them.
- (h) AI shots: generation errors and idle people. Only #2 above; no warped faces were seen.
- The old card-tap MAJOR in b07 is gone (b07 now shows the Discover card).
- out/youtube.txt (file dated 06:36) discloses the AI voice and the AI footage. It credits Pexels, gives the demo link with "(demo mode)", says "not affiliated with or endorsed by Bilt", names no teammates, and gives the right repo link. It frames the giving as simulated and fictional demo data. PASS.

## Final 2 check

### Step A: narration text (script/beats.json, final-2 version, checked about 6:57 AM)

The question for each sentence: with no on-screen labels left, does it state as fact something that is false or not built? The story is framed as hypothetical by "What if" (b00) and "Picture Marisol" (b04).

- b03, CHANGE: "Backed turns those sitting points into something real, right where you live." This states as fact that Backed already converts points. It does not: giving is simulated, no points move (TALLY line 41), and settlement and payouts are only proposed. Fix: "Backed is built to turn those sitting points into something real, right where you live."
- b00: PASS. A question.
- b02b: PASS. It reads as argument. Optional: "Plenty of people never even spend them" is an unsourced claim; "Many points just sit unspent" is softer.
- b01: PASS.
- b02: PASS. Matches PROJECT-DRAFT lines 67-71. "Bilt members already give points" is true (donations launched in August).
- b04-b11: PASS, inside "Picture Marisol". The 49 / $147 / 50th / $3 / $150 numbers match STATUS.md steps 5-6. b06's "reviews every campaign before it goes live" is a built feature (the review queue with six checks, STATUS step 4).
- b12: PASS. It says "can" and "may".
- b13: PASS. The calculator is built, and the $29/mo Backed Partners plan exists on Whop (WHOP.md).
- b14: PASS. "Next up" presents Rent Day as a next step, not as something that exists.
- b15: PASS.
- Note: beats.json b10 onscreen still carries `example_badge: "EXAMPLE STORY · FICTIONAL"`. If the owner wants no labels, it has to be removed; the film is checked for it in step B.
- Note: with every label gone, out/youtube.txt is the only place that says the story and data are fictional and that giving is simulated. Keep that sentence there.

I sent this to the sub-conductor at about 6:57 AM.
- b02c, added about 7:05 AM ("Here is the idea. On Backed, any neighbor can start a campaign for a cause nearby: a school fundraiser, a coat drive, a food pantry. Neighbors back it with their points, and a local business matches each new supporter."): PASS under "Here is the idea." Each clause matches the build: starting a campaign, the three categories, giving points (simulated, said here as the idea), and a fixed match per new supporter up to a cap (STATUS steps 3, 5, 6). Optional precision: starting a campaign requires Bilt sign-in, so "any Bilt member" is more exact than "any neighbor".
- b03 after b02: it reads right with the "Backed is built to turn ..." fix.

### Step B: out/backed-demo-final2.mp4 (2:32.8, written 07:08), checked 07:09-07:13

I looked at one frame every 2 s (77 frames), plus frames at 4-10 per second around 1:00-1:08.

Result: 0 BLOCKER, 0 MAJOR, 4 MINOR.

| # | Sev | Time | Finding | Fix |
|---|---|---|---|---|
| 1 | MINOR | ~1:02 | One 2 s sample showed an empty white app card with no content where the campaign form belongs, under "So Marisol starts a campaign...". I could not reproduce it at 4-10 fps across 1:00-1:07.5, so it is probably a single blank frame where the c_start clip cuts in. | Trim the clip's first frame(s), or step through 1:01-1:03 frame by frame to confirm. |
| 2 | MINOR | 0:00-0:04 (b00 title shot) and ~0:55-1:01 (b05) | Stock st08: a blue product box in the bag shows a partial word ("DON..."). It is not clearly a brand. | Accept, or trim to frames where the box is turned away. |
| 3 | MINOR | out/youtube.txt | "Backed is a hackathon project that turns Bilt Points into neighborhood crowdfunding" states as fact what b03 now words as "built to turn". The next sentence does say giving is simulated. | "...a hackathon project built to turn Bilt Points into neighborhood crowdfunding..." |
| 4 | MINOR | 2:26-2:32 (closing card) | The card shows backed-bilt.netlify.app with no "Public demo, demo mode" label. That is acceptable, since it claims nothing, and youtube.txt says "(demo mode)". | Optional: add " · Public demo" after the URL. |

Confirmed:
- No AI clip remains. Every frame is one of these: real stock (st08 title shot, the masked volunteers, food box, VOLUNTEER/FOOD van, brownstone street with a SPEED BUMP sign), app cards, motion scenes, or text cards.
- No badge or footnote remains. The app screens' own text stays, as accepted.
- No placeholder, black frame or frozen stretch (check.py).
- The b00 title "Back your block. / With Bilt Points." and both text cards ("Cash feels like spending." / "Points don't.") are legible.
- The 1M-points card keeps its source line "Source: Bilt Rewards newsroom, "The First Million"".
- Numbers are continuous:
  - pantry 34,300 / 50,000 and 49 supporters;
  - $147 of $150 used, then +$3 unlocked, then $150 of $150, Match complete;
  - match scene $135 → $138 → $150, ending "50th supporter: +$3, $150 of $150".
- Closing card: the wordmark, "give where you live", backed-bilt.netlify.app, github.com/Wally-Ahmed/backed, eeg/hack @ Bilt HQ and "Narration: AI-generated voice." are all fully inside the frame.
- Captions follow the 17-beat narration in play order (b00, b02b, b02c, b02, b03 ... b15). Whisper differs only on harmless words: "Bilt" heard as "built", spelled-out numbers, "Bleaker", "wap". None are clipped.
- Narration fact-check: b03 now says "Backed is built to turn ...", and b02c passes (step A).
- out/youtube.txt (06:57) discloses fictional demo data, simulated giving, the AI voice and Pexels. It says "not affiliated with or endorsed by Bilt", gives the demo link (demo mode) and the repo, and names no teammates. AI footage is no longer mentioned, which is correct now that none is used. See #3 for the one fix.
