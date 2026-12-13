# PHASE0 b-roll: generative video API check
Date: 2026-12-13, ~4:50 AM. Leg E2. Docs read only; no API calls, no accounts, no keys touched.
VERIFIED = read in vendor docs today. UNVERIFIED = secondary source or not found.

## HEADLINE
The OpenAI Videos API (Sora) is SHUT DOWN. Removal date was Sep 24, 2026; today is Dec 13, 2026. The OPENAI_API_KEY on this machine cannot generate video. Expect failure on POST /v1/videos.
- VERIFIED: https://developers.openai.com/api/docs/deprecations lists Videos API, sora-2, sora-2-pro, sora-2-2025-10-06, sora-2-2025-12-08, sora-2-pro-2025-10-06: all shutdown Sep 24, 2026 (notice Mar 24, 2026), replacement "No one-to-one replacement".
- VERIFIED: https://developers.openai.com/api/docs/guides/video-generation says the Sora 2 models and Videos API "were shut down on September 24, 2026".
- VERIFIED: https://developers.openai.com/api/docs/changelog shows no new OpenAI video generation model in 2026. The only video entry after Mar 2026 is `video_read` (video understanding, Dec 11), which analyzes video and does not generate it.
- Secondary: https://help.make.com/openai-sora-and-video-modules-deprecation-by-september-24-2026 and https://dev.to/mr_manushukla/sora-2-and-the-videos-api-shut-down-on-24-september-2026-the-migration-and-the-real-cost-per-second-bek. (Some blogs claim a Mar 24 API shutdown; the official table says Sep 24. Either date is past.)
- I did not test the endpoint (no calls allowed). A 404/410/model_not_found style error is expected; I could not confirm the exact error text.

## A. OpenAI Sora (historical reference only, now unusable)
1. Model ids were `sora-2` (fast) and `sora-2-pro` (quality). 1920x1080 needed sora-2-pro. Org verification: not mentioned in the docs I read (UNVERIFIED either way). A 403 would be moot.
2. Last known prices (secondary, UNVERIFIED except the 1080p line): sora-2 720p $0.10/s; sora-2-pro 720p $0.30/s, 1792x1024 $0.50/s, 1080p $0.70/s (the $0.70 is VERIFIED in the changelog, Mar 12, 2026). 4 clips x 8 s = 32 s: $3.20 (sora-2 720p), $9.60 (pro 720p), $22.40 (pro 1080p).
3. Sizes seen in docs: `1280x720`, `1920x1080`, `1080x1920`; seconds seen: 8, 16, 20 (Mar 2026 changelog said up to 20).
4. Flow was POST /v1/videos (model, prompt, size, seconds), poll GET /videos/{id}, then GET /videos/{id}/content for the MP4 (VERIFIED, guide page above). Download URL valid ~1 h. Moot now.
5. Content rules: no real people or public figures, no copyrighted characters or music, under-18-suitable content, input images with faces rejected (VERIFIED, guide page). Watermark / C2PA: not stated on the page (UNVERIFIED).

## B. Google, the working alternative (needs a NEW key)
Veo 3.1 is also gone. VERIFIED (https://aistudio.google.com/docs/video): `veo-3.1-generate-preview`, `veo-3.1-fast-generate-preview`, `veo-3.1-lite-generate-preview` were shut down Oct 22, 2026. The current Google model is `gemini-omni-1.2-flash` (older gemini-omni-1.1-flash deprecated, routes to 1.2).
- VERIFIED (https://aistudio.google.com/docs/omni): REST `POST https://generativelanguage.googleapis.com/v1beta/interactions`, header `x-goog-api-key`. Python: `client.interactions.create(model="gemini-omni-1.2-flash", input="...")`. Fields: `duration` "3s" to "15s" (default "10s"), `aspect_ratio` "16:9" (default) or "9:16", `resolution` "360p" | "720p" (default) | "1080p" (upscaled) | "4k" (upscaled), `delivery` "uri" for files over 4 MB (needs store=true). Inline result is base64 at `output_video.data`; URI result is polled via files.get until ACTIVE, then downloaded.
- VERIFIED price (https://aistudio.google.com/docs/pricing): about $0.07/s at 720p, $0.104/s at 1080p (upsampled), $0.209/s at 4K. Free tier: "Not available". 4 clips x 8 s = 32 s: about $2.24 at 720p, $3.33 at 1080p. Native audio is included in output (price not split out).
- VERIFIED: "All generated videos include SynthID watermarking" (invisible, detectable programmatically). Content safety filters apply to prompts and output. Docs list no rule banning generated people (the people limits are about uploaded images of recognizable people). Latency: docs give none (UNVERIFIED; expect minutes).
- Key: https://aistudio.google.com/apikey (VERIFIED). Whether a card is required is not stated; because the free tier is "Not available" for video, assume billing must be enabled on the project (UNVERIFIED inference).

## C. Others (one line each)
- Runway API: prepaid credits, $0.01 each, no separate plan mentioned. gen4_turbo 5 credits/s ($0.05/s), gen4.5 12 credits/s ($0.12/s); it also resells veo3.1 (40 credits/s with audio) and gemini_omni_flash_1.2 (7 credits/s at 720p). VERIFIED: https://docs.dev.runwayml.com/guides/pricing/ . One key could cover many models.
- Luma API: Ray 3.2, billed per 5-second block, rates vary by resolution; third-party figures conflict ($0.06/s draft to $0.64/s at 1080p). UNVERIFIED; official page https://docs.agents.lumalabs.ai/guides/pricing/ (not read). Billing requirement not confirmed.

## Cost summary for 4 x 8 s (32 s) landscape
- Gemini Omni 1.2 Flash: ~$2.24 (720p), ~$3.33 (1080p).
- Runway gen4_turbo: ~$1.60; gen4.5: ~$3.84. Runway gemini_omni_flash_1.2 720p: ~$2.24.
- OpenAI: not available.

## Caution for prompts (any vendor)
No brand names or logos, no real or recognizable people; use distant or from-behind unidentifiable figures; no copyrighted music. Expect a SynthID (Google) or similar invisible mark; disclose AI b-roll where required.
