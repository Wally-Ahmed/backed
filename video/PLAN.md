# Backed demo video: plan

Written Sun 12/13 ~4:40 AM by the video sub-conductor. Deadline: Tally closes 8:00 AM.

## His ask (WhatsApp, Sun 12/13)

- 4:22 AM: "wake up the same coding subcontractor that managed the demo build and have it create the demo video with the following pipeline" (pipeline brief pasted, cut off mid Phase 2).
- 4:24 AM: "This video editing process should be treated the same way coding projects are. Divided into sub legs graded on difficulty with the appropriate agents and models. We should lean More to opus, however, for any creative task".
- 4:32 AM: upload is YouTube unlisted (main agent uploads).
- 4:33 AM, voice: "I don't have one just pick the most realistic male American voice that is likely to be indistinguishable" and "Try avoiding using the ones that most people would recognize". So: a stock TTS narrator. It is a narrator, never presented as Wally.

## Scope and cut lines

One ~3:00 cut. No 90-second cut, no generative b-roll.

| time | gate |
|---|---|
| 5:45 | PLAIN CUT rendered and submittable (captures, cards, burned-in captions, narration if ready) |
| 6:30 | narration locked in |
| 7:15 | final render |
| 7:30 | handed to main agent |

Output: `out/backed-demo.mp4`, H.264 High, yuv420p, 1920x1080, 30 fps, AAC 48 kHz stereo, `+faststart`. Plus `out/youtube.txt` (title + 2-line description).

## Decisions (one line each)

- ffmpeg 8.0.1 here has no drawtext/subtitles/libass: all text is rendered to PNG (PIL) or in HTML scenes, then overlaid.
- No Remotion (not installed; install costs time and disk). Motion graphics are HTML scenes, frame-stepped with Playwright and piped straight into ffmpeg. No frame sequences on disk.
- Playwright 1.59.1 pinned in `video/package.json`. Browser: the cached headless shell, passed as `executablePath` = `~/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell` (verified launching 4:34 AM). No browser download.
- Not captured live: the real Bilt sign-in (its session lives only in the automation Chrome on 9222, off limits) and the Bilt staging checkout (password wall, hand-typed card). The cut uses the labeled demo stub paths plus an on-screen note that each was verified once, per STATUS.md.
- Captured live: the Whop access check on `localhost:45454` with the real read-only key.
- No personal or teammate names on screen. End card: backed-bilt.netlify.app ("public demo, demo mode"), eeg/hack @ Bilt HQ.
- Narration: OpenAI TTS, stock male American voice chosen by audition (leg V). Every API call in `qc/spend-ledger.md`.
- Added folder `edit/` (the compositor) next to his folder list.

## Story arc (his Phase 2, adapted)

| # | section | target | visuals |
|---|---|---|---|
| 1 | Before state | 0:00-0:20 | motion `m_before`, capture `c_discover` |
| 2 | The handoff: start a campaign | 0:20-0:55 | capture `c_start` |
| 3 | Behind the glass: review + sponsor matching | 0:55-1:40 | capture `c_review`, motion `m_glass`, `m_match` |
| 4 | The deliverable: funded, match unlocked, bag +$2 | 1:40-2:25 | capture `c_pantry`, `c_give`, `c_bag`, `c_funded` |
| 5 | The ongoing loop: Rent Day, sponsor calculator, Whop Backed Partners | 2:25-2:55 | motion `m_rentday`, capture `c_calc`, `c_whop` |
| close | What is real, what is simulated | 2:55-3:05 | motion `m_close` |

## Fact rules (every leg)

Source of truth: `../STATUS.md`, then `../docs/DEMO-SCRIPT.md`, then the "What is real vs simulated" paragraph in `/Users/wally/Documents/School/hackathons/bilt-eeg-2026-12/TALLY-ANSWERS.md`.

- Every number is real or labeled. Demo data is labeled "Demo data". Calculator numbers are "illustrative assumptions". Rent Day is a vision line, labeled "Vision". Production flow (Bilt settles in dollars, payouts) is proposed, "to confirm with Bilt".
- Never say "staging" or "real" over a simulator clip. The staging purchase and the real Member MCP sign-in are "verified once, not shown".
- No turnaround time for review is confirmed: never state one.
- Whop: verified = owner `wallydev` unlocks, a real non-member (`whop`) gets the upsell. Not checked: a paying customer, the deployed site's gate.
- The 1M points fact: "more than 1 million Bilt Points in about five weeks", "three national nonprofits", source on screen: Bilt Rewards newsroom, "The First Million".
- Deployment: say only "public demo, demo mode" (STATUS.md and DEMO-SCRIPT.md are stale on this).
- The narrator says "we". It never says it is Wally.

## Contracts (fixed; a leg that needs a change stops and asks)

All paths relative to `video/`. Video: 1920x1080, 30 fps, H.264 yuv420p.

### `script/beats.json` (leg B)

```json
{ "fps": 30, "size": [1920, 1080],
  "beats": [
    { "id": "b01", "section": 1,
      "kind": "motion | capture",
      "source": "m_before",
      "narration": "One spoken paragraph.",
      "captions": ["caption chunk, max 2 lines of 44 chars", "..."],
      "badge": "DEMO DATA | SIMULATED | ILLUSTRATIVE | VISION | LIVE WHOP CHECK | null",
      "note": "small footnote or null",
      "onscreen": { "free-form text for the motion scene": "..." },
      "claims": [ { "text": "...", "source": "STATUS.md: ..." } ]
    } ] }
```

Caption chunks cover the narration word for word, in order. `script/backed-demo.md` is the readable version.

### Capture clips (leg A): `build/capture/<id>.mp4` + `build/capture/manifest.json`

`{ "clips": [ { "id", "path", "duration", "description", "server": "sim|45454", "events": [ { "t": 3.2, "label": "clicked Give 100 points" } ] } ] }`

Clip ids: `c_discover`, `c_start`, `c_review`, `c_pantry`, `c_give`, `c_bag`, `c_funded`, `c_calc`, `c_whop`. No audio. A visible cursor and unhurried pacing; the editor trims with the event times.

### Motion scenes (leg C): `animation/scenes/<id>.html` + `animation/render.mjs` → `build/motion/<id>.mp4` + `build/motion/manifest.json`

Each scene is self-contained, 1920x1080, and exposes `window.__duration` (seconds) and `window.__seek(t)` (sets every animation to time t, deterministic). `?d=<seconds>` stretches the scene (holds lengthen, moves keep their speed). Text comes from `script/beats.json` `onscreen`. Scene ids: `m_before`, `m_glass`, `m_match`, `m_rentday`, `m_close`. Same manifest shape as capture.

### Narration (leg V): `build/voice/<beat id>.wav` (48 kHz) + `build/voice/manifest.json`

`{ "voice", "model", "beats": [ { "id", "path", "duration", "text_sha256" } ] }`. Cache key = sha256(text + voice + model + settings); pinned text copy in `voice/pinned/<beat id>.txt` (committed).

### Edit (leg D): `edit/build.py` + `edit/edl.json` → `build/seg/<beat id>.mp4` → `out/backed-demo.mp4`

- Beat length = narration wav length + 0.5 s when a wav exists, else words / 2.4 + 0.8 s.
- `edl.json` holds the edit decisions per beat: clip in/out, speed, zoom/pan regions, callouts.
- A clip shorter than its beat holds its last frame. A missing clip gets a labeled placeholder card, so the build never fails.
- Captions, badge and note are PIL PNG overlays. Audio: narration, plus a quiet synthesized bed (ffmpeg, no licensed music), silent AAC if nothing else.

## Legs

| id | goal | grade | model | effort | owns | after | budget |
|---|---|---|---|---|---|---|---|
| B | Script: beats, narration, captions, on-screen text, claims table (CREATIVE) | medium | Opus | high | `script/` | - | 0.6M |
| A | Capture harness and the nine screen clips | medium | Opus | high | `capture/`, `build/capture/` | - | 2.5M |
| C | Motion design: five HTML scenes + frame-step renderer (CREATIVE) | hard | Opus (creative; his "lean more to opus") | high | `animation/`, `build/motion/` | text from B | 2.5M |
| D | Compositor + edit decisions (CREATIVE edit) | medium | Opus | high | `edit/`, `assets/`, `build/seg/`, `out/` | placeholders first, then A, C, V | 2.5M |
| E | Phase 0 docs check: OpenAI TTS (model, voices, instructions, price), ElevenLabs clone facts | easy | Sonnet | high | `qc/PHASE0.md` | - | 0.4M |
| V | Narration: audition 2-3 voices on one beat, pick, generate all beats, master (CREATIVE pick) | medium | Opus | high | `voice/`, `build/voice/`, `qc/spend-ledger.md` | B, E | 1.0M |
| F | Independent fact-check + technical QC of the cut | medium | Opus | high | `qc/` (except PHASE0, ledger) | plain cut; again on final | 1.0M |

Parallel now: B, A, C, D, E. V after B and E. F after the plain cut. Sub-conductor commits by path after review; legs do not commit.

## Hard limits (pasted into every brief)

- No passwords, codes or secrets typed, read or printed. Never cat, grep values from, or print an env file. Keys are read in-process by the program only.
- Nothing posted, uploaded, pushed or deployed. No installs beyond what is pinned here.
- Leave the server on `localhost:45454` running. Never touch the automation Chrome on port 9222.
- Disk: `df -h /` before every render or capture. Below 1.5 GB free: stop, clean up, report. No PNG frame sequences on disk. Delete intermediates as you go. Headless browsers only through Playwright's default temporary profile, closed in a `finally`.
- Edit only the files your leg owns.
- A refusal by the permission layer is reported, never worked around.

## Baseline

App repo at `ea68dfa`: typecheck clean, 473 tests pass, build passes (STATUS.md). The video legs do not change app code, so the app suite is not re-run.

## Not in this cut

A 90-second cut, generative b-roll, a voice clone, licensed music, live capture of the Bilt sign-in or staging checkout.

## Contract addendum: durations

`python3 edit/build.py durations` writes `build/durations.json` = `{ "<source id>": seconds }` (beat length per motion scene and capture clip). `node animation/render.mjs [--only <id>]` reads it when present and renders each scene at exactly that length. Each motion beat maps to exactly one scene id, and each scene id is used by exactly one beat.

## REWORK (5:33 AM): story first

His feedback on the plain cut, WhatsApp 5:32-5:33 AM: "The issue is that you are giving a technical breakdown of how it would work and how to use it, which is something that should act the very least be pushed all the way to the back and mitigated and brushed over at least during the video they can read about it in the documentation if they want to take specifics supposed to be an introduction to the problem and the idea is to play towards [heart] strings. We should start off by introducing the problem illustrating at giving a user story. We should start by saying that people are interested in supporting local initiatives such as donating to charity," and "And we shouldn't just pan over to videos that are unrelated that seems out of place we need more related shots".

Earlier scope changes, same morning: 4:38 "Use the overall best realistic, voice and best pipeline to create the most high-quality cinematic and realistic videos. I am willing to provide API credit for whatever platform you need." (ElevenLabs narration, AI establishing shots through his Google AI Pro plan in Flow); 4:55 on Flow's first-use screens: "Opt out to everything you can".

New arc: people want to help close to home; the Bilt 1M-points fact once; the gap; an example neighbor (Marisol, the app's seeded fictional organizer, labeled "Example story · fictional") and the pantry; the idea in two sentences; the match unlocking (the heart); one short sponsor beat; the Rent Day vision; a short closing card that carries real-vs-simulated and "Details in the docs and repo". No narrated how-it-works. Length 2:30 to 2:55.

Contract changes:
- `beats.json` beats carry `visuals: [ { "source", "from" } ]` (`from` = fraction of the beat where that picture starts). Kinds: capture, motion, broll.
- B-roll is a primary picture. New shots `assets/broll/s01..s10.mp4` (Flow, Omni 1.2 Flash, 24 credits each), plus br1, br2, br4 reused. Shot list: `script/broll.json`. Every b-roll frame carries "ILLUSTRATIVE · AI-GENERATED".
- `build/durations.json` gives each motion scene its on-screen seconds (fraction x beat length).
- m_glass is cut. m_match is re-styled as the emotional peak. m_close is a compact closing card.

Rework legs:

| id | goal | grade | model | owns |
|---|---|---|---|---|
| B2 | Story-first script and related shot list (CREATIVE) | medium | Opus (resumed B) | `script/` |
| F2 | Fact-check of the new script text before voicing; then QC of the rework cut | medium | Opus (resumed F) | `qc/` |
| V2 | Re-voice, same voice (Mike Mills, eleven_v4) | easy-medium | Opus (resumed V) | `voice/`, `build/voice/` |
| R2 | Ten related shots in Flow, his everyday Chrome | medium | Sonnet | `assets/broll/` |
| C2 | Motion scenes for the new script (CREATIVE) | hard | Opus (resumed C) | `animation/` |
| A2 | Continuity re-record of four captures | medium | Opus (resumed A) | `capture/` |
| D2 | Edit of the rework cut (CREATIVE) | medium | Opus (same leg D) | `edit/`, `out/` |

Times: script 5:56; text fact-check 6:01; voice 6:10; inputs freeze 6:35; first rework cut 6:45; QC; final 7:10 (hard 7:15). Fallbacks: the rework with whatever shots are in hand; then `out/backed-demo-plain-0524.mp4` (passed QC 15/15 and the fact-check with no blockers).

## Rework status (6:18 AM)

- Script: 15 beats, story first. b01 reworked at 5:50 on the owner's 5:37 AM words ("swiping their bill card", "a family ... donating to their child's school", "a clothing drive"): shots s11, s12, s13 added.
- Faces: allowed since 5:51 AM ("I'm OK with faces if it's not distorted and discernible as AI"); garbled or readable signs are still trimmed.
- Voice: ElevenLabs, Mike Mills, eleven_v4, post tempo 0.93; 130.2 s of speech; holds added by the editor; film 2:37.
- Shots: s01..s13 (Flow, 1080p) + br1, br2, br4. mp4 files are gitignored (81 MB); the manifest and ledger are committed.
- Captures: c_start and c_review re-recorded at 6:05 to show Marisol's own campaign.
- Motion: m_before, m_match, m_rentday, m_close re-made; m_glass cut.
- Frozen files in out/: backed-demo-plain-0524.mp4 (first cut, fallback), backed-demo-story-cut2-0613.mp4 (story cut shown to the owner).
- Rework legs: B2 script (Opus, medium, creative), V2 voice (Opus, medium), R2 Flow shots (Sonnet, medium, browser), C2 motion (Opus, hard, creative), A2 capture (Opus, medium), D2 edit (Opus, medium, creative), F2 QC and fact-check (Opus, medium).

## Final status (7:15 AM)

Owner's 6:50 to 7:03 AM notes reshaped the film once more: no AI footage at all, no on-picture labels or footnotes, points hook first, the idea explained before the statistic, short upbeat close, music only at the opening, the match peak and the close.

- Upload file: `out/backed-demo-final3.mp4` (2:32.8, -14.4 LUFS, true peak -2.0 dBTP). Same picture as `out/backed-demo-final2.mp4`, music bed 5 dB lower.
- Play order: b00, b02b, b02c, b02, b03, b04 ... b15 (b01 parked under `cut_beats` in `script/beats.json`).
- Pictures: Pexels stock (st01, st02, st03, st04, st07, st08), app cards, motion scenes, two text cards. No clip from `assets/broll` or `assets/yt` is used.
- Disclosure now lives only in `out/youtube.txt` and the repo docs (owner's decision).
- QC: `qc/QC-REPORT.md` "Final 2", `qc/FACTCHECK.md` "Final 2 check". Nobody has listened to the audio by ear.
- Stale: `script/backed-demo.md` does not yet show b02c or the removal of b01; `script/beats.json` is the source of truth.
- Fallbacks: `out/backed-demo-final2.mp4`, `out/backed-demo-final.mp4`, `out/backed-demo-cut3safe-0643.mp4`, `out/backed-demo-plain-0524.mp4`.
