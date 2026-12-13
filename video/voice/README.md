# Narration (leg V)

Stock TTS narrator saying "we". It is never presented as the owner, and no recording of a real person was used (stock or library voices only, no cloning).

**No human has listened to any of these files yet.** The pick rests on measurements plus one audio-model rating per round, which is weak evidence. Please listen to the audition files before the final render.

## Selected track: ElevenLabs (primary)

- **Voice:** "Mike Mills - Natural Conversations", `sEvGe9OwdHzYMnAxOHZM`. Shared-library voice, category `high_quality`, American male, middle-aged, conversational/casual, about 31.6M characters used in the past year. It was used directly by voice_id. Adding it to the account was not needed, and the key cannot add voices anyway.
- **Model:** `eleven_v4`.
- **Endpoint:** `/with-timestamps?output_format=wav_48000`. 48 kHz was allowed on this account, verified by the probe.
- **Settings:** stability 0.5, similarity_boost 0.75, style 0, speaker boost on, seed 4242. There is no `speed` (v4 does not support it).
- **Stitching:** beats are rendered in order. Each request carries `previous_request_ids` (the last 3 ids) and `next_text`; beat 1 carries `next_text` only. The API accepted these on every beat. Whether prosody actually carried over cannot be measured without listening. To fall back to text-only context, rerun with `--no-stitch`.
- **Measured cost:** about 0.21 to 0.25 credits per character, read from the `character-cost` response header.
- **Why this voice:**
  - Owner's ask: "the most realistic male American voice that is likely to be indistinguishable", avoiding the ones "most people would recognize".
  - All 21 premade defaults were excluded (Adam, Brian, Bill, Chris, Eric, Roger and the rest).
  - Huge library voices were also excluded. Jon, Adam, Brian and Mark each have 2 to 18 billion characters a year.
  - The narration-category voices with billion-scale usage were skipped too. Three high-quality conversational voices with modest usage were auditioned on b07.
  - Mike Mills tied for the best model rating and had the lowest, most clearly male pitch (117 Hz). Its round-trip transcript was clean.

| b07 audition | dur s | spoken w/s | median F0 Hz | pauses (total s) | whisper word errors | gpt-audio-1.5 rating (nat / US / real person) |
|---|---|---|---|---|---|---|
| Mike Mills `sEvGe9…` | 12.73 | 2.83 | 117 | 4 (1.14) | 1/25 (a "$" formatting artifact) | 8 / 9 / 8: "slight synthetic crispness on the numbers" |
| Vance `kQWyq6…` | 12.28 | 2.93 | 124 | 3 (0.87) | 1/25 | 8 / 9 / 8: "numbers feel a bit rushed" |
| Odom `O25OBJ…` | 13.98 | 2.58 | 154 | 4 (1.31) | 1/25 | 6 / 8 / 6: "announcer tone" |

**Total ElevenLabs narration:** 161.4 s, or 168.4 s with 0.5 s gaps (about 2:48). That is under the 168 to 180 s narration window. No tempo change was applied. `--tempo 0.96` (post-only, no new credits) would bring it to about 168 s; that is the sub-conductor's call.

## Fallback track: OpenAI

- **Voice:** `gpt-4o-mini-tts`, voice `ash`, `response_format: wav`, output 24 kHz resampled to 48 kHz. Post tempo is `atempo 1.07`.
- **Instructions text:** see `OPENAI_INSTRUCTIONS` in `tts.py`. It asks for a calm American man in his thirties, conversational, no announcer or sales energy, about 150 wpm, numbers said plainly, Bilt said like "built", Whop rhyming with "shop".
- **Total:** 181.6 s, or 188.6 s with gaps (3:09). That is 1.6 s over the 180 s cap even at the 1.07 maximum tempo.
- **Why ash:**
  - Spoken pace was in range: 2.53 w/s on b07, against 2.96 for cedar (too fast) and 2.61 for verse.
  - Pitch was clearly male (112 Hz, against cedar 146 and verse 142).
  - Round-trip had 1/25 errors. Cedar had 0/25, and verse misheard the numbers ("34,350,000").
  - The first gpt-audio-1.5 round rated ash best: 8/8/7, against cedar 7/8/6 and verse 6/7/5.
  - In the second round, judged next to the ElevenLabs clips, the same model gave ash 5/8/5. Model ratings are not stable, so treat them as a hint only.
  - Cedar's full track was also rendered (155.5 s, 2:42, too short). It is kept in `build/voice/openai/cedar/`.
  - The 2023 defaults (alloy, echo, fable, onyx, nova, shimmer) were avoided.

| b07 audition | dur s | spoken w/s | median F0 Hz | whisper errors | rating round 1 |
|---|---|---|---|---|---|
| ash | 14.21 | 2.53 | 112 | 1/25 | 8 / 8 / 7 |
| cedar | 12.15 | 2.96 | 146 | 0/25 | 7 / 8 / 6 |
| verse | 13.78 | 2.61 | 142 | 3/25 | 6 / 7 / 5 |

## Commands (run from `video/`)

```
python3 voice/tts.py audition --provider openai --beat b07 --voices cedar,verse,ash
python3 voice/tts.py all --provider openai --voice ash --tempo 1.07 [--no-select]
python3 voice/tts.py voices --provider elevenlabs [--use-case conversational --sort trending --search NAME]
python3 voice/tts.py probe --voice <voice_id>          # tiny request: credits/char, format allowed
python3 voice/tts.py audition --provider elevenlabs --beat b07 --voices <id>,<id>,<id>
python3 voice/tts.py all --provider elevenlabs --voice sEvGe9OwdHzYMnAxOHZM [--tempo X] [--no-stitch] [--only b01,b02]
python3 voice/tts.py select --provider elevenlabs|openai [--voice V]   # switch track, no API calls
python3 voice/tts.py check                                             # verify selected track
python3 voice/tts.py measure <wav>... --text-beat b07
python3 voice/tts.py rate <wav>...                                     # gpt-audio-1.5 rating
```

## Layout and contract

- `build/voice/<beat>.wav` holds the selected track: 48 kHz, mono, 16-bit. Each file is trimmed to about 80 ms of silence at each end and normalized two-pass to -19 LUFS with true peak at or below -2 dBTP.
- `build/voice/manifest.json` = `{provider, voice, model, settings (incl. post_tempo), beats:[{id, path, duration, text_sha256, spoken_sha256}]}`. `text_sha256` is the sha256 of the `narration` field in beats.json.
- Per-voice renders live in `build/voice/<provider>/<voice>/`. Each has `<beat>.raw.wav` (provider output), `<beat>.wav` (processed) and `<beat>.json` (cache key, request id). ElevenLabs renders also have `<beat>.align.json` (raw alignment) and `<beat>.align.final.json` (times shifted by the trimmed lead silence and divided by the tempo, so they match the processed wav).
- **Cache:** the key is sha256 of (spoken text, provider, model, voice, settings). A beat whose key is unchanged is not re-requested. A tempo change only re-runs post-processing. Stitching context is not in the key.
- **Pinned text:** `voice/pinned/<beat>.txt` holds the exact spoken text, after `pronounce.json`. On-page and spoken text are the same except for the URL and the written-out numbers.
- `check` flags a beat whose narration changed since render, spoken w/s outside 2.0 to 3.2, clipping, or loudness more than 1 LU off target.

## Pronunciation

`pronounce.json` makes these replacements:

- "backed-bilt.netlify.app" becomes "backed dash bilt, dot netlify, dot app".
- 34,300, 50,000, 50th, "1 million" and "12 percent" are written out.

"Bilt" and "Whop" are not respelled. Whisper hears Bilt as "built", which is the intended sound. Whop cannot be verified by transcript, so listen to b13.

## Keys and spend

- Each provider parses ONE variable from ONE file in-process at call time and passes it straight into the request header.
- The key is never in `os.environ` and never printed or logged.
- Errors carry the response body only. Only whitelisted response headers are read: request-id and character-cost.
- `qc/spend-ledger.md` has one row per call (cache hits at $0), a USD estimate, and the ElevenLabs credits total with the 11,000 stop built into the code.

## Disclosure

The OpenAI usage policies require telling viewers that the TTS voice is AI-generated (PHASE0 A6). ElevenLabs' terms likely expect the same. The video or YouTube description needs an "AI-generated narration" line. That is the sub-conductor's or editor's decision, not this leg's.

## Not verified

- No human listening.
- Whether stitching changed the prosody.
- How Whop is pronounced.
- Whether seed 4242 makes retakes repeatable on v4.
- The USD figures for the rating calls (prices are guessed).

## Check of the selected ElevenLabs track (12/13 ~5:08 AM)

`check`: no problems flagged. All 14 beats are present; spoken pace is 2.47 to 3.03 w/s; median F0 is 103 to 121 Hz; loudness is -19.0 to -19.4 LUFS; nothing is clipped; no beat is truncated (every transcript ends on the beat's last words). Round trip, whisper base.en: 0 to 3 errors per beat, except b01 at 6/34, where whisper heard "Built numbers gave" for "Bilt members gave". Listen to b01 first. b13 transcribes "Whop" as "WAP", which fits the intended pronunciation (rhymes with "shop").

## b01 retake (12/13, sub-conductor request)

The seed 4242 take was heard as "Built numbers gave" by whisper three times: plain decoding, beam search 5, and an initial prompt. Three more seeds were tried with `next_text` kept. Seed 7 gave 11.24 s and "members". **Seed 1234 gave 11.53 s, 2.95 w/s and "members", and was kept.** Seed 98765 still gave "numbers". The pace of the kept take is closest to the original (11.71 s, 2.90 w/s). The other beats are untouched. `b01.json` carries `seed_override: 1234`. Its cache key is set to the default-settings key, so `all` keeps this take. The old take is saved in the scratchpad only. Pinned text is unchanged (same words). This used 129 credits.

## Re-voice for the story-first script (12/13, about 6:05 AM)

`script/beats.json` was replaced with 15 new beats (b01 to b15, 349 words), so every beat was re-rendered. Voice and settings did not change: Mike Mills on `eleven_v4`, stability 0.5, similarity 0.75, style 0, speaker boost on, seed 4242, stitched, natural tempo. I did not try stability 0.45 under the deadline.

The fact-check then changed the text of b11, b12 and b13, and only those three were rendered again.

`pronounce.json` gained "50th" -> "fiftieth" (already there) and kept "1 million" -> "one million". A "150 dollar" rule was added and removed the same minute, because it said "hundred-and-fifty". b09 was rendered again without it.

Narration totals 119.2 s, or 126.7 s with 0.5 s gaps. The ElevenLabs credits total is 1339, so the re-voice cost 540.

The b01 seed note above refers to the OLD script's b01 and no longer applies.

The OpenAI fallback renders in `build/voice/openai/` still use the OLD script and are stale. Re-render them with `all --provider openai --voice ash --no-select` if a fallback is needed.

### Tempo, b02 retake and round trip (about 6:15 AM)

- **Tempo 0.93 on all 15 beats (sub-conductor's call):** the read ran about 3.0 words/s, too brisk for the story. The change is post-processing only, with no new credits. `.align.final.json` files are divided by 0.93, and the manifest has `settings.post_tempo` = 0.93. Narration now totals 128.4 s, or 135.9 s with gaps.
- **b02 retake:** seeds 4242 and 7 were heard as "Built numbers feel it too". Seed 1234 was heard as "Built members" and was kept. `b02.json` carries `seed_override: 1234`, and its key is set to the default key.
- **Proper nouns in the round trip** (whisper base.en, before the tempo change):
  - Marisol: OK in b04, b05, b06 and b11.
  - Christopher Street pantry: OK.
  - Bleecker Market: heard "Bleaker", which sounds the same.
  - Bilt: heard "built" (intended).
  - Whop: heard "WAP" (rhymes with shop).
  - Rent Day: OK.
  - 50th: heard "50th".
  - b06 came back as "a goal in point" for "points". This looks like whisper; listen to it.
- **OpenAI fallback:** `build/voice/openai/` holds the OLD script and is not re-rendered (sub-conductor: not needed).
- **Credits:** ElevenLabs total is 1391.

- **b01 new opening (owner):** re-rendered alone with the same voice, settings, tempo 0.93 and stitching. It is now 8.98 s, and the round trip is exact. Narration totals 130.2 s, or 137.7 s with gaps. ElevenLabs credits total 1424.

### Peppier re-voice, 17 beats (12/13 about 6:55 AM)

- **New beat order:** b00, b02b, b01, b02, b03 ... b15.
- **Tempo:** the 0.93 slowdown is OFF. Every beat is at native tempo (post_tempo 1.0), and the alignment files are regenerated without the tempo division.
- **Re-rendered:** b00, b02b, b01, b02, b03, b04, b06 and b14, because their text changed. Settings are identical (stability 0.5, seed 4242), stitched in the new order.
- **b02:** with its new text it is heard as "Built members" at seed 4242, so the old seed override is no longer used.
- **b03:** heard as "Back to turns" for "Backed turns" at seed 4242 and again at seed 1234 (the retake cost 39 credits). The same mishearing on two takes points to whisper, not the read, so the seed 4242 take is kept. Listen to it.
- **Totals:** narration 132.4 s, or 140.9 s with gaps. ElevenLabs credits total 1683 (before the b14/b15 revision).
- **b14 and b15 revised (about 6:56 AM):** both re-rendered at tempo 1.0 with the same settings, and both round trips are exact. The last word of b15 is not clipped. b15 is padded with 0.22 s of silence (`tail_pad_s` in its json and in the manifest), for a tail of about 0.3 s. Re-running with `--tempo` would drop that pad. Narration totals 125.5 s, or 134.0 s with gaps. ElevenLabs credits total 1725.
- **b03 revised by the fact-check (about 6:58 AM):** re-rendered alone. It is now 8.51 s and transcribes word for word ("Backed is built to turn"). The beat order is now b00, b02, b02b, b03, b01, b04 ... b15, and the other beats were not re-rendered. Narration totals 126.4 s, or 134.9 s with gaps. ElevenLabs credits total 1758.
- **b02c added, b01 dropped (7:01 AM):** b02c ("Here is the idea...") was rendered alone, stitched after b02b and before b02. It is 13.13 s and transcribes word for word. b01 is out of the manifest and its pinned text was removed; its build files are left in place. Narration totals 131.4 s, or 139.9 s with gaps. ElevenLabs credits total 1806.
