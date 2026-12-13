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
