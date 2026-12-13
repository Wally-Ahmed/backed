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

---

# B+. ElevenLabs as PRIMARY route (follow-up, ~4:55 AM; docs only, no API calls, no spend, no key reads)

## B+1. Model, credit cost, plans
- VERIFIED best quality / long-form: `eleven_v4`, "most emotionally rich, expressive", "perfect for long-form narration", 100,000 chars per request, 90+ languages. https://elevenlabs.io/docs/overview/models. Runner-up for stability on long form: `eleven_multilingual_v2` (10,000 chars/request, "most stable on long-form generations"). `eleven_v3` (5,000 chars) has no request stitching and no speed.
- Credits per character: NOT stated in docs. The pricing page lists plan allowances in CHARACTERS for v4/v3/v2 (same bucket) and API price $0.08 per 1K chars for v4/v3/v2 (Flash/Turbo $0.04). https://elevenlabs.io/pricing/api. So ~2,600 chars costs about 2,600 characters of allowance (UNVERIFIED that 1 credit = 1 char), or about $0.21 at API rate. The free 10,000-char allotment covers roughly 3 full reads of the 430-word script (1 take + 2 retakes), fewer if the owner's credits are a different pool.
- VERIFIED plans (monthly, v4/v3/v2 characters): Free $0 = 10,000; Starter $6 (first month $1) = 75,000; Creator $22 (first month $11) = 275,000; Pro $99 = 1,238,000; Scale $299 = 3,738,000. Every plan covers ~10,000; Free is exactly 10,000 and cannot use the Voice Library via API (see B+3).

## B+2. with-timestamps endpoint (all VERIFIED: https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps)
- `POST https://api.elevenlabs.io/v1/text-to-speech/{voice_id}/with-timestamps` (header `xi-api-key`; US/EU/IN/SG regional hosts exist).
- Query: `output_format` (default `mp3_44100_128`), `enable_logging`. Formats include `mp3_44100_{32,64,96,128,192}`, `opus_48000_{32..192}`, `pcm_{8000,16000,22050,24000,32000,44100,48000}`, `wav_{8000,16000,22050,24000,32000,44100,48000}`, `alaw_8000`, `ulaw_8000`. **`wav_48000` and `pcm_48000` exist; the page states no plan requirement for them.** Stated plan gates: `mp3_44100_192` needs Creator+; any 44.1 kHz PCM/WAV needs Pro+ (UNVERIFIED whether 48 kHz carries the same gate; test once with a short string before the full run, and fall back to `wav_24000`/`mp3_44100_128` + ffmpeg resample).
- Body: `text` (required), `model_id` (default `eleven_multilingual_v2`, so set `eleven_v4`), `language_code`, `voice_settings` {`stability` 0.5, `similarity_boost` 0.75, `style` 0, `use_speaker_boost` true, `speed` 1, `clone_strength`}, `previous_text`, `next_text`, `previous_request_ids` (max 3), `next_request_ids` (max 3), `seed` (0..4294967295), `apply_text_normalization` (auto/on/off), `pronunciation_dictionary_locators` (max 3).
- Response 200: `audio_base64`, `alignment` {`characters`, `character_start_times_seconds`, `character_end_times_seconds`}, `normalized_alignment` (same fields, for the normalized text, so numbers/abbreviations may differ from the raw text). Audio is base64 inside JSON (decode it); the request id for stitching comes from the `request-id` response header (VERIFIED in the stitching guide).
- CONTRADICTION: `speed` is NOT supported on `eleven_v3`/`eleven_v4` (https://elevenlabs.io/docs/eleven-agents/customization/voice/best-practices/conversational-voice-design and the OpenAI-migration guide). It works on multilingual_v2/flash (range 0.7 to 1.2). Pace on v4 comes from the voice and from `stability`, or ffmpeg `atempo` afterwards. v4 and v3 also do not support SSML `<break>` tags (https://elevenlabs.io/docs/overview/capabilities/text-to-speech/best-practices); use punctuation, ellipses and paragraph breaks.
- OpenAI `instructions` has no ElevenLabs equivalent; delivery is voice + `voice_settings` (migration guide: https://elevenlabs.io/docs/eleven-api/guides/how-to/text-to-speech/migrate-from-openai).

## B+3. Picking a voice via the API
- VERIFIED: `GET https://api.elevenlabs.io/v1/shared-voices` (https://elevenlabs.io/docs/api-reference/voices/voice-library/get-shared). Query: `page_size` (max 100, default 30), `page` (from 0), `category` (professional | famous | high_quality), `gender`, `age`, `accent`, `language`, `locale`, `search`, `use_cases` (list), `descriptives` (list), `featured`, `min_notice_period_days`, `include_custom_rates`, `include_live_moderated`, `owner_id`, `sort` (created_date default | usage_character_count_1y | trending | cloned_by_count). Valid `accent` values come from `GET /v1/voices/accents`. Rate limit: 600 tokens/min, each request costs 1 + page*page_size//50 (changelog). Example: `?gender=male&accent=american&use_cases=narration&category=professional&sort=usage_character_count_1y&page_size=30` (exact enum spellings for gender/age/use_cases values are UNVERIFIED; inspect a first unfiltered response or the accents endpoint).
- Response per voice: `voice_id`, `public_owner_id`, `name`, `accent`, `gender`, `age`, `descriptive`, `use_case`, `category`, `preview_url`, `free_users_allowed`, `usage_character_count_1y`, `cloned_by_count`, `rate`, `live_moderation_enabled`, `is_added_by_user`. **`category` values include `premade` (the stock default voices) vs `professional`/`high_quality`/`cloned`/`generated`/`famous`: that is how defaults are told apart from library voices.** Drop `category == "premade"` rows to avoid the over-used defaults.
- Adding to the account: VERIFIED the endpoint is `POST /v1/voices/add/{public_user_id}/{voice_id}` (public_user_id = `public_owner_id` from the listing) (https://elevenlabs.io/docs/changelog). The reference page itself returned 403 so body and slot limits are UNVERIFIED. VERIFIED: the voice library is not available via the API to free-tier users (https://elevenlabs.io/docs/overview/capabilities/text-to-speech); per-plan "My Voices" slot caps were not found, UNVERIFIED. Some library voices can be used by `voice_id` directly, but adding first is the documented path.
- Named American male narration voices (UNVERIFIED: from ElevenLabs library marketing pages and a third-party directory, not API-checked; must be re-found through `shared-voices` with `search=` to get the real `voice_id`): "David - American Narrator" (middle-aged American male, narration), "Declan Sage - Authoritative Storyteller" (deep, standard American, slightly husky), "John Doe - Deep" (middle-aged American, audiobooks), "Aaron Wright - Smooth Delivery No Matter What" (middle-aged American male), "Frederick Surrey - Science Storyteller" (accent not confirmed). Sources: https://elevenlabs.io/voice-library/documentary-narrator-voice , https://elevenlabs.io/voice-library/professional-narrator-voices , https://elevenlabs.io/voice-library/adult-male-voices
- Over-used premade defaults to AVOID (UNVERIFIED from memory; docs do not list premade names): Adam, Antoni, Josh, Brian, Bill, Daniel, George, Chris, Charlie, Callum, Clyde, Liam. A guaranteed filter is `category != "premade"`.

## B+4. Recommended voice_settings, calm natural narration
- VERIFIED guidance: "most common setting is stability around 50, similarity around 75, style 0" (https://elevenlabs.io/docs/eleven-creative/playground/text-to-speech); lower stability (0.30 to 0.50) = more emotional/dynamic, higher (0.60 to 0.85) = consistent but can sound monotone (conversational voice design page above); for Eleven v4 "adjust `stability` to control emotional range" (migration guide example uses 0.4).
- Proposed for calm product narration on `eleven_v4`: `{"stability": 0.5, "similarity_boost": 0.75, "style": 0, "use_speaker_boost": true}` and omit `speed`. Raise stability to 0.6 if the read wanders between takes; lower to 0.4 if flat. Pin `seed` for repeatable retakes (best effort only). Whether v4 honors style/similarity_boost/speaker_boost is not stated (UNVERIFIED); stability is the documented v4 control.

## B+5. Request stitching
- VERIFIED fields: `previous_request_ids` / `next_request_ids` (max 3 each; most recent last for previous; IDs no older than 2 hours; read the previous audio fully before using its ID when streaming), `previous_text` / `next_text` (ignored if the matching request_ids are also sent). "Results are best when the same model is used across generations." https://elevenlabs.io/docs/eleven-api/guides/how-to/text-to-speech/request-stitching and the convert-with-timestamps page.
- Model support: VERIFIED not available on `eleven_v3`. For `eleven_v4`, the guide's examples use `eleven_v4` with `previous_request_ids` (so it appears supported) but the docs never state it outright (UNVERIFIED). Safe plan: test with 2 short beats on v4; if stitching is ignored, fall back to `eleven_multilingual_v2` (documented most stable long-form) or send the whole script in one request (2,600 chars fits easily, 100,000 limit) and cut per-beat using the alignment timestamps.
- Practical recipe: send beat N with `previous_text` = tail of beat N-1 and `next_text` = head of beat N+1 (the docs give no length cap for the non-dialogue endpoint; the dialogue endpoint caps these at 100 chars), plus `previous_request_ids` = the request-ids already generated; to redo beat 2, pass beat 1's id as previous and beat 3's id as next.

## Summary of changes to earlier assumptions
1. ElevenLabs `speed` is unavailable on v4 (earlier OpenAI `speed` was also unreliable).
2. 48 kHz output is available on ElevenLabs (`wav_48000`/`pcm_48000`) but plan gating is unconfirmed; OpenAI maxes at 24 kHz.
3. ElevenLabs gives character-level timestamps in the same call, so scene timing comes free; OpenAI needs ffprobe.
