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

---
## FOLLOW-UP 2026-12-13 (~5:00 AM): Google AI Pro consumer subscription ($19.99/mo)
Docs read only. VERIFIED = read on Google pages today.

1. **API billing is separate; Pro does not include video API quota.** VERIFIED: https://one.google.com/about/google-ai-plans/ lists for Pro "expanded limits in AI Studio for prototyping" with Gemini 4 Neon and Nano Banana 3, and 1,000 Flow credits, but no Gemini API / video-generation quota (also "$40 monthly Google Cloud credits" for Pro, per that page; I could not confirm they are usable on gemini-omni API billing, UNVERIFIED). https://support.google.com/googleone/answer/16287445 says AI credits cover Gemini, Flow and Antigravity only and does not mention the API. So API calls for gemini-omni-1.2-flash would need their own AI Studio key with billing (see section B above).
2. **Consumer apps for video with Pro.**
   - Flow (labs.google/flow, support.google.com/flow): VERIFIED https://support.google.com/flow/answer/16352836. Models: Omni Flash 1.2 (Text to Video, Frames to Video, Ingredients, Video to Video; paid subscribers get 3 to 15 s clips and Extend 3 to 10 s) and Veo 3.1 Lite (720p, 4, 6 or 8 s). Monthly allowance for Pro: 1,000 credits, no rollover (VERIFIED https://support.google.com/flow/answer/16526234, https://one.google.com/about/google-ai-plans/).
   - Credits per clip (VERIFIED, same credits page): Omni 1.2 at 360p = 1 credit/s, at 720p = 3 credits/s (up to 10 s; 6 credits/s for seconds 11 to 15). So an 8 s 720p Omni clip = 24 credits (about 40 clips per month); 8 s 360p = 8 credits. Veo 3.1 Lite 4/6/8 s at 720p = 10 credits for Pro. Veo 3.1 Fast and Quality are NOT on the current credit table, so their availability and cost for Pro are UNVERIFIED (a search snippet said 20 and 100 credits, older/inconsistent pages). The prompt-box settings in the app show the live values.
   - Gemini app video feature and Google Photos Veo/Remix: the plans page mentions the Omni Flash video model with "more Remix and Veo 3 photo-to-video in Google Photos (US only)". Gemini app clip length, resolution and limits were not found (UNVERIFIED); the linked "Gemini Apps limits and upgrades for Google AI subscribers" page was not read.
3. **Watermark.** VERIFIED (https://support.google.com/flow/answer/16353333): all Veo/Omni/Nano Banana outputs carry invisible SynthID. A "Visible watermarking" toggle sits in Flow's profile-picture menu; a visible mark is forced on only in India, South Korea and Vietnam for anyone not on Ultra 20x. The page says nothing separate about Pro. Older FAQs/third-party sites said Pro had a visible Veo mark and Ultra did not (UNVERIFIED, likely superseded by the toggle). Secondary source (https://www.techrepublic.com/article/news-google-gemini-visible-watermarks-optional/ via search snippet, page blocked 403) says SynthID and C2PA metadata remain even with the visible mark off. So for a US Pro user: turn the toggle off BEFORE generating; check a downloaded clip to confirm.
4. **Flow download options for Pro.** VERIFIED: Omni 360p clips can be upscaled to 720p or 1080p for 0 credits (1-10 s clips; 1 credit per extra second over 10 s); 4K upscale is Ultra only (https://support.google.com/flow/answer/16526234, https://support.google.com/flow/answer/16352836). Veo 3.1 Lite outputs 720p. A full list of download file options (native 720p vs upscaled export, GIF) was not found on a Google help page (UNVERIFIED). Practical path: generate at 360p (cheap), upscale to 1080p free, download.

Recommendation: Flow with Pro costs no extra money for 3 to 4 establishing shots (about 8 to 24 credits each of 1,000), is manual (browser, no API), gives up to 1080p via upscale, and has SynthID plus possible C2PA metadata. Use the API route only if scripted generation is required.
