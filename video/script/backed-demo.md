# Backed demo video: narration script

Leg B, Sun 12/13 ~4:55 AM. Machine version: `beats.json` (same text). Narrator: professional, "we", never named.

14 beats, 414 spoken words, about 172 s of speech at 2.4 words/s; with +0.5 s per beat about 180 s (about 3:00).

Sections: 1 before state, 2 the handoff, 3 behind the glass, 4 the deliverable, 5 the ongoing loop, 6 close (contract uses numeric `section`; the close is 6).

## Beats

### 1. b01 · section 1 · motion `m_before`

> Bilt members gave more than 1 million Bilt Points in about five weeks, to three national nonprofits. People clearly want to give with their points. But nothing lets them give on their own block.

- Visual: Motion: the newsroom fact builds (1 million points, five weeks, three national nonprofits), then a neighborhood block with nothing to give to.
- Badge: none
- On screen (verbatim for the motion designer):
  - headline: More than 1 million Bilt Points in about five weeks
  - labels:
    - Given to three national nonprofits
    - Nothing for your own block
  - source_line: Source: Bilt Rewards newsroom, "The First Million"
- Words: 34

### 2. b02 · section 1 · capture `c_discover`

> So we built Backed: crowdfunding for your own neighborhood, paid in Bilt Points. Members start campaigns, Backed reviews them, and neighbors back them. Everything here is labeled demo data.

- Visual: Capture: Discover, six seeded campaigns, the Demo data badge.
- Badge: DEMO DATA
- Note: Campaigns, organizers and sponsors are fictional.
- Words: 29

### 3. b03 · section 2 · capture `c_start`

> A member connects Bilt, here through the labeled demo sign-in. A goal over 50,000 points is blocked. A valid one shows pending review. Nothing is live yet.

- Visual: Capture: Start a campaign, labeled demo stub sign-in, goal over 50,000 blocked, valid goal shows Pending review.
- Badge: DEMO DATA
- Note: Sign-in shown: labeled demo stub. Real Bilt Member MCP sign-in verified once on localhost, not shown.
- Words: 27

### 4. b04 · section 3 · motion `m_glass`

> Part of Backed is people, not screens. Software runs the campaign page and the match math. By design, Backed reviews every campaign before it goes live, and pairs it with a local sponsor.

- Visual: Motion: behind the glass. Two lanes, software and people, interleaving along the flow: start, review (six checks), sponsor paired, neighbors back it.
- Badge: none
- On screen (verbatim for the motion designer):
  - headline: Software and people, in one service
  - labels:
    - Software
    - People
    - Review: six checks
    - Sponsor paired
  - software_label: Software: campaign page, points, match math
  - people_label: People: review every campaign, pair a local sponsor
  - flow:
    - Member starts a campaign
    - Backed reviews it: six checks
    - Local sponsor paired
    - Neighbors back it
  - footnote: Review and sponsor pairing are part of the service design.
- Words: 33

### 5. b05 · section 3 · capture `c_review`

> Here is the reviewer's screen. Approve stays locked until all six checks are ticked. We approve, and the campaign appears on Discover.

- Visual: Capture: Reviewer view, six checks ticked, Approve unlocks, campaign card appears on Discover.
- Badge: DEMO DATA
- Note: Reviewer view in the demo simulator.
- Words: 22

### 6. b06 · section 3 · motion `m_match`

> The sponsor match is simple. Each new supporter unlocks a fixed dollar match from that sponsor, up to a cap. So the sponsor always knows its maximum.

- Visual: Motion: supporters arrive one by one, each adds a fixed $ to a meter that stops at the cap; demo example 49 to 50, $147 to $150.
- Badge: none
- On screen (verbatim for the motion designer):
  - headline: Each new supporter unlocks a fixed match
  - labels:
    - New supporter: fixed $ from the sponsor
    - Up to a cap
    - Cap reached: no more match
  - example: Demo: 49 supporters, $147 of $150. 50th supporter: +$3, $150 of $150
  - example_badge: DEMO DATA
- Words: 27

### 7. b07 · section 4 · capture `c_pantry`

> Here is the pantry campaign, stocking up for the holidays: 34,300 of 50,000 points, 49 supporters, and 147 dollars of a 150 dollar match used.

- Visual: Capture: pantry campaign, 34,300 / 50,000 points, 49 supporters, $147 of $150.
- Badge: DEMO DATA
- Words: 25

### 8. b08 · section 4 · capture `c_give`

> We give 100 points. That makes the 50th supporter, so the last 3 dollars unlock: 150 of 150. A second gift gets no match. Giving is simulated, and no points leave any account.

- Visual: Capture: Give 100 points, 50th supporter, $3 unlocked, $150 of $150; a second gift, no match.
- Badge: SIMULATED
- Note: Giving is simulated. No points move.
- Words: 33

### 9. b09 · section 4 · capture `c_bag`

> A backer can also buy a 12 dollar holiday grocery bag from the sponsor. The campaign gets 2 dollars more, once.

- Visual: Capture: Buy the bag, $12, demo checkout, back on the campaign +$2 once.
- Badge: SIMULATED
- Note: Checkout shown: demo. One real Bilt staging purchase with the test card verified once, not shown. No real money moved.
- Words: 21

### 10. b10 · section 4 · capture `c_funded`

> A funded campaign shows where the money went. This proof is seeded demo data. In the design, the organizer posts it for every backer.

- Visual: Capture: funded campaign, "Funds used" proof (seeded).
- Badge: DEMO DATA
- Note: "Funds used" proof is seeded.
- Words: 24

### 11. b11 · section 5 · motion `m_rentday`

> Now picture it as a loop: every Rent Day, members back their block's campaigns in a couple of taps. That part is our vision, not built.

- Visual: Motion: Rent Day on a calendar, the block's campaigns surface, a tap to back one. VISION badge throughout.
- Badge: VISION
- On screen (verbatim for the motion designer):
  - headline: Your block's campaigns, every Rent Day
  - labels:
    - Rent Day
    - Your block's campaigns
    - Back one in a couple of taps
  - badge: VISION
  - footnote: Vision. Not built.
- Words: 26

### 12. b12 · section 5 · capture `c_calc`

> Sponsors need the numbers to work. With illustrative assumptions, a 250 dollar sponsorship leaves 30 dollars of profit, a 12 percent return, and break-even at 32 purchases. Raise the match too far, and it turns red.

- Visual: Capture: Sponsor calculator tiles ($250, $30, 12%, 32), match raised until red.
- Badge: ILLUSTRATIVE
- Note: Illustrative assumptions.
- Words: 36

### 13. b13 · section 5 · capture `c_whop`

> Sponsors get this calculator through Backed Partners on Whop, at 29 dollars a month. This access check is live: a real non-member gets the upsell, and the owner account unlocks it.

- Visual: Capture: live Whop check on localhost:45454. Username "whop" gets the $29/mo upsell; "wallydev" unlocks the calculator, "Checked with Whop".
- Badge: LIVE WHOP CHECK
- Note: Checked: owner account and a non-member. Not checked: a paying customer, or the gate on the public demo.
- Words: 31

### 14. b14 · section 6 · motion `m_close`

> So, what is real. Campaigns, sponsors and points here are fictional or simulated, and no points move. A real Bilt sign-in and a test-card staging purchase were verified once, not shown. Settlement and payouts are proposed, to confirm with Bilt. Public demo, demo mode, at backed-bilt.netlify.app.

- Visual: Motion: three groups, real / simulated / proposed, then the URL card backed-bilt.netlify.app, "Public demo, demo mode", eeg/hack @ Bilt HQ.
- Badge: none
- On screen (verbatim for the motion designer):
  - headline: What is real, what is simulated
  - real:
    - Bilt sign-in (Member MCP): verified once on localhost, not shown
    - Bilt staging checkout, test card: verified once, not shown
    - Whop access check: run live on localhost, shown
  - simulated:
    - Campaigns, sponsors, points: fictional or simulated
    - Giving: simulated, no points move
  - proposed:
    - Settlement and payouts: proposed, to confirm with Bilt
  - labels:
    - Real
    - Simulated
    - Proposed
  - url: backed-bilt.netlify.app
  - url_label: Public demo, demo mode
  - event: eeg/hack @ Bilt HQ
- Words: 46

## Claims

| beat | claim | source |
|---|---|---|
| b01 | More than 1 million Bilt Points in about five weeks, three national nonprofits | PROJECT-DRAFT.md section 1 (Bilt Rewards newsroom, "The First Million"); PLAN.md fact rules |
| b02 | Six seeded campaigns, Demo data badge | STATUS.md What works 1 |
| b02 | Backed reviews every campaign; sponsor match per new supporter, up to a cap | STATUS.md What works 4-6; TALLY-ANSWERS.md In production paragraph (design) |
| b03 | Connect via demo stub | STATUS.md What works 2 |
| b03 | Goal over 50,000 blocked; valid goal shows Pending review | STATUS.md What works 3 |
| b03 | Real Member MCP sign-in verified once on localhost | STATUS.md Bilt, live: Sign in with Bilt, about 2:45 AM |
| b04 | Backed reviews every campaign before it goes live (design) | TALLY-ANSWERS.md In production paragraph; PROJECT-DRAFT.md Pitch |
| b04 | Local sponsor match | PROJECT-DRAFT.md section 1 Pitch (design) |
| b05 | Six checks, Approve locked until all six ticked, campaign appears on Discover | STATUS.md What works 4; DEMO-SCRIPT.md beat 4 |
| b06 | Fixed match per new supporter, up to a cap | STATUS.md What works 5-6; DEMO-SCRIPT.md beat 2 |
| b06 | Cap reached, second gift gets no match | STATUS.md What works 6 |
| b07 | 34,300 of 50,000 points, 49 supporters, $147 of $150 | STATUS.md What works 5 |
| b08 | Give 100 points: 50th supporter, $3 unlocked, $150 of $150; second gift no match | STATUS.md What works 6 |
| b08 | Giving simulated, no points leave any account | TALLY-ANSWERS.md What is real vs simulated; DEMO-SCRIPT.md simulated list |
| b09 | $12 bag, +$2 added once | STATUS.md What works 7 |
| b09 | Purchase gives nothing back, like a donation | DEMO-SCRIPT.md beat 6; PROJECT-DRAFT.md Decisions (demo payment) |
| b09 | Staging purchase verified once | STATUS.md Bilt, live, about 2:55 AM |
| b10 | Funds used proof is seeded | DEMO-SCRIPT.md simulated list; TALLY-ANSWERS.md |
| b10 | Organizer posts proof of use, every backer sees it (design) | PROJECT-DRAFT.md section 0 |
| b11 | Rent Day line is a vision | PROJECT-DRAFT.md section 0 (closing vision line); PLAN.md fact rules |
| b12 | $250 cost, $30 profit, 12%, break-even 32; higher match turns red | STATUS.md What works 8 |
| b13 | Backed Partners, $29/mo, upsell for non-members | STATUS.md Whop section; docs/WHOP.md What it does |
| b13 | whop gets upsell, wallydev (owner, admin) unlocks | docs/WHOP.md Live with the real key |
| b13 | Not checked: paying customer, deployed gate | docs/WHOP.md Not verified |
| b14 | Fictional/simulated, no points move | TALLY-ANSWERS.md What is real vs simulated |
| b14 | Sign-in and staging purchase verified once | STATUS.md Bilt, live |
| b14 | Settlement proposed, to confirm with Bilt | PROJECT-DRAFT.md How it works in production; PLAN.md fact rules |
| b14 | Public demo, demo mode at backed-bilt.netlify.app | PLAN.md fact rules (Deployment); TALLY-ANSWERS.md decision B |

## Flags

Lines that could be read as a capability, a turnaround or a fact we have not confirmed. Each is worded to stay true; the fact-check leg should look at these first.

1. b02 "Backed reviews them" and b04 "By design, Backed reviews every campaign ... and pairs it with a local sponsor": this is the service design, not a staffed team today. b04 says "By design"; b02 is present tense describing the service. No review turnaround is stated anywhere.
2. b04 "Part of Backed is people, not screens": a framing line. It must not be paired with visuals of a team, faces or an ops room.
3. b05 "Here is the reviewer's screen": the clip is the simulator's Reviewer view (note on screen). Nobody is shown reviewing in production.
4. b06 "Each new supporter unlocks a fixed dollar match ... up to a cap": verified in the simulator (49 to 50, $3, cap $150). We do NOT claim that a repeat gift by the same supporter is excluded below the cap; b08 says only "A second gift gets no match" (the demo case is at the cap).
5. b09 "The campaign gets 2 dollars more, once": over the DEMO checkout (badge SIMULATED, note says the one staging purchase was verified once, not shown). The narration does not say staging or real over this clip.
6. b10 "In the design, the organizer posts it for every backer": proof posting is a design line; the shown proof is seeded.
7. b11 Rent Day: VISION badge and "not built" in narration. Nothing implies Bilt offers it.
8. b13 "This access check is live ... the owner account unlocks it": the owner (admin), not a paying customer. Not checked: a paying customer, the gate on the public demo (note on screen). The clip runs on localhost:45454, not the public site.
9. b14 "A real Bilt sign-in and a test-card staging purchase were verified once, not shown" (kept in one caption chunk so "verified once" never shows alone): said over the motion close, never over a simulator clip. "Settlement and payouts are proposed, to confirm with Bilt."
10. b14 URL: narration says "backed-bilt.netlify.app" literally (captions must match). Leg V should check the TTS reads it as "backed bilt dot netlify dot app"; if not, adjust pronunciation in the TTS input only and keep the caption.
11. b08 "no points leave any account" and b14 "no points move": true for the simulator and the labeled real-account mode (STATUS.md, TALLY-ANSWERS.md).
12. b01 newsroom fact: "more than 1 million Bilt Points in about five weeks, to three national nonprofits", source line on screen.

## Contract notes

- The close beat uses `section: 6` (PLAN.md lists it as "close", the contract wants a number).
- `onscreen` keys are free-form as the contract allows: `headline`, `labels`, `source_line`, `flow`, `software_label`, `people_label`, `example`, `example_badge`, `footnote`, `real`, `simulated`, `url`, `url_label`, `event`, `badge`.
- `m_close` onscreen: "Settlement and payouts" sits in its own `proposed` list, not under `simulated`. Every motion beat has `headline`, `labels`, `source_line` (null when none) and `badge`.
- b13 narration does not say "Checked with Whop"; that text is visible in the clip only.
- b09 says "The campaign gets 2 dollars more, once" ("from the sponsor" is in the sentence before).
- The claims table cites document sections, not line numbers.
- Captions differ from narration only by money: "150 dollars" style in narration, "$150" in captions.
