# Phase 0: docs verification and machine audit (2026-12-13, ~4:50 AM)

Marks: VERIFIED = read in vendor docs today. UNVERIFIED = secondary source, memory, or inference.
No API calls were made, no spend, no keys read.

## A. OpenAI text-to-speech

### A1. Models
- VERIFIED: `POST /v1/audio/speech` accepts `tts-1`, `tts-1-hd`, `gpt-4o-mini-tts`, `gpt-4o-mini-tts-2025-12-15`. https://developers.openai.com/api/reference/resources/audio/subresources/speech/methods/create
- VERIFIED, CONTRADICTS ASSUMPTION: all of these (plus the 2025-03-20 snapshot) are **deprecated, shutdown 2027-01-06**. Still usable today. OpenAI's suggested migration is the Realtime API (`gpt-realtime-2.1-mini`, not supported on /v1/audio/speech). https://developers.openai.com/api/docs/guides/text-to-speech and https://developers.openai.com/api/docs/models/gpt-4o-mini-tts
- Recommended for natural narration: `gpt-4o-mini-tts` (alias, resolves to snapshot 2025-12-15). Only it takes `instructions`; tts-1/tts-1-hd are lower quality. VERIFIED (guide).
- Newest OpenAI speech product is GPT-Live (`gpt-live-1.1`, `gpt-live-1`), billed $0.05/min active, $0.02/min standby; it is a session/realtime product, not the audio.speech endpoint. VERIFIED (https://developers.openai.com/api/docs/pricing). Not used here.

### A2. Voices
- VERIFIED: built-in voices on gpt-4o-mini-tts: alloy, ash, ballad, coral, echo, fable, nova, onyx, sage, shimmer, verse, marin, cedar (13). Docs: "For best quality, we recommend using marin or cedar." tts-1/tts-1-hd support only 9: alloy, ash, coral, echo, fable, onyx, nova, sage, shimmer. So **ballad, verse, marin, cedar are exclusive to gpt-4o-mini-tts.** (guide URL above)
- VERIFIED: OpenAI's docs give NO gender or pitch description for any voice, and do not say which are newest.
- UNVERIFIED (memory + launch dates): alloy, echo, fable, onyx, nova, shimmer are the original 2023 tts-1 voices (most used/recognised); ash, ballad, coral, sage, verse came with the 2024-25 realtime/4o voices; marin and cedar are newest (gpt-realtime launch, 2025-08-28; confirmed by https://openai.com/index/introducing-gpt-realtime that both launched that day, Realtime-only at first).
- UNVERIFIED gender: cedar = male, marin = female (so cedar is the only newest male); masculine-leaning: ash, ballad, echo, onyx, verse, fable (fable British-leaning). A human must audition on openai.fm. Candidates for "realistic American male, not a default": **cedar** (newest, docs-recommended), **verse**, **ash**; fallback **ballad**. Avoid onyx/echo/alloy/fable (original, widely recognised).

### A3. Instructions, speed, format
- VERIFIED: `instructions` (string, max 4096 chars) works on gpt-4o-mini-tts, NOT on tts-1/tts-1-hd; controls accent, emotional range, intonation, tone, pace, whispering. Docs example: `"Speak in a cheerful and positive tone."`
  - Suggested narration instructions: `"Calm, natural American male product narrator. Warm and conversational, like explaining to a colleague. Steady medium-slow pace, short pauses at sentence ends, no sales-pitch energy, neutral General American accent."`
- CONTRADICTION (partly): API reference lists `speed` 0.25 to 4.0, default 1.0 (VERIFIED). But OpenAI staff on the forum said speed is NOT supported for gpt-4o-mini-tts and users report it is ignored (UNVERIFIED, forum: https://community.openai.com/t/new-tts-model-gpt-4o-mini-tts-ignoring-speed-parameter/1154883). Do not rely on it; control pace via `instructions`, or tempo-adjust with ffmpeg `atempo`.
- VERIFIED formats: mp3 (default), opus, aac, flac, wav, pcm. Only PCM's rate is documented: 24 kHz, 16-bit signed little-endian, headerless. **48 kHz is not offered**; resample (ffmpeg `-ar 48000`). WAV rate is presumably 24 kHz too (UNVERIFIED). Docs recommend wav/pcm for fastest response.

### A4. Limits and price
- VERIFIED: `input` max 4096 characters per request (API ref). Model page says max input 2,000 tokens (https://developers.openai.com/api/docs/models/gpt-4o-mini-tts). 430 words is about 2,700 chars / ~600 tokens, so one call fits, but chunk per scene anyway (also keeps retakes cheap and gives scene-level durations).
- VERIFIED price: text input $0.60 / 1M tokens, audio output $12.00 / 1M tokens (https://developers.openai.com/api/docs/pricing). Not per character (tts-1 is $15 / 1M chars; tts-1-hd $30 / 1M chars).
- UNVERIFIED estimate: about $0.015 per audio minute (secondary: Neowin, forum); OpenAI publishes no per-minute figure. 3 minutes (~430 words) is about **4 to 5 cents**; budget 10 cents for retakes.

### A5. Timestamps
- VERIFIED absent: the speech endpoint docs describe no timestamps and the response is raw audio only. **Measure wav duration ourselves** (ffprobe, per scene chunk). If word timing is needed, run local whisper or similar on the output (not tested).

### A6. Disclosure
- VERIFIED: the TTS guide states the usage policies require "a clear disclosure to end users that the TTS voice they are hearing is AI-generated and not a human voice." Service Terms section 1(b) carries the same for Prompt-to-Voice ("Customer must clearly disclose that generated speech is AI-generated"), https://openai.com/policies/service-terms/. **Put a spoken or on-screen "AI-generated narration" line in the video/description.**

## B. ElevenLabs (record only; 0 credits)

### B1. Professional Voice Clone
- VERIFIED requirements: Creator plan or above (Free and Starter have no PVC slots; Creator has 1). Bare minimum 30 min audio, recommended 1 hour+, 30 to 180 min range. Must pass voice verification (read lines aloud once each in the browser; failing all attempts means wait 24 h or contact support). Own voice only. https://elevenlabs.io/docs/creative-platform/voices/voice-cloning/professional-voice-cloning
- VERIFIED training time: docs give 3 to 6 hours in the FAQ and "6 to 24 hours" in the status section; the docs do not reconcile them. (Search snippet cited 2 to 6 h, UNVERIFIED.)
- **Verdict: ready within 3 hours = no, not realistically.** Plus it needs a paid plan and 30+ min of clean source audio first. Consistent with the assumption "PVC cannot train before 8 AM" (4:50 AM + 3 to 24 h, plus recording time); it is likely, not guaranteed, that it misses 8 AM.

### B2. Instant Voice Clone
- VERIFIED: needs 10 s minimum total, 1 to 2 min recommended, under 3 min; created immediately, no training. https://elevenlabs.io/docs/creative-platform/voices/voice-cloning/instant-voice-cloning (page does not state the plan). UNVERIFIED: IVC is generally paid-plan (Starter+). Free tier: VERIFIED allotment of 10,000 characters on Eleven v4/v3/Multilingual v2 and 20,000 on Turbo-class (https://elevenlabs.io/pricing/api); account here has 0 credits.

### B3. Best TTS model and timestamps
- VERIFIED: best quality `eleven_v4` (100,000 chars/request), also `eleven_v4_turbo`, `eleven_v3` (5,000), `eleven_multilingual_v2` (10,000, most stable long-form), `eleven_flash_v2_5`. https://elevenlabs.io/docs/overview/models
- Credit multiplier: NOT stated in the docs read (only that flash_v2_5 is 50% cheaper per character via API). UNVERIFIED: 1 credit per char standard, 0.5 for Flash/Turbo.
- VERIFIED: `POST /v1/text-to-speech/{voice_id}/with-timestamps` returns `audio_base64` plus character-level `alignment` (characters, start/end seconds) and `normalized_alignment`. https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps

## C. Remotion (record only, not used)
- VERIFIED: CLI `npx remotion render <entry|serve-url> <composition-id> <out>`; Node API `renderMedia({composition, serveUrl, codec, outputLocation, inputProps})` from `@remotion/renderer`, after `bundle()` and `selectComposition()`. https://www.remotion.dev/docs/render , https://www.remotion.dev/docs/cli/render

## D. Machine audit (done by sub-conductor at 4:30 AM; copied, not re-run)
ffmpeg 8.0.1 (libx264, aac; NO drawtext/subtitles/libass), ffprobe 8.0.1, node v25.6.1, npm 11.9.0, python 3.14.3 with Pillow 12.2.0, uv 0.11.3, Playwright 1.59.1 pinned in video/package.json with cached headless shell build 1228, ELEVENLABS_API_KEY not set in the shell.

## Flags against assumptions
1. "OpenAI TTS has style instructions": TRUE for gpt-4o-mini-tts only (not tts-1/tts-1-hd). But the model is deprecated, shutdown 2027-01-06; fine for this build.
2. "PVC cannot train before 8 AM": supported (3 to 24 h plus 30+ min audio, paid plan, verification).
3. `speed` is documented but reportedly ignored by gpt-4o-mini-tts; use instructions or ffmpeg atempo.
4. Output is 24 kHz, not 48 kHz; resample.
