# Flow steps that worked (leg R, 2026-12-13 ~05:08-05:15)

Account: his everyday Chrome via Claude in Chrome, signed in as his Google AI Pro account. Open your OWN tab.

1. First-use and privacy screens are already passed, so you should not see them. Do not tick any opt-in box if they appear.
2. Go to https://flow.google.com/ . The home page has a "New project" tile (about x=708,y=738 in a 1418x840 view). Or open my project: https://flow.google.com/project/01113c4f-e6c4-4b9d-9b28-0a3f0dd95866 (holds br2 and br4; a changelog "Get started" dialog may appear once, click it).
3. Flow has NO classic prompt bar. Generation goes through the agent chat panel on the right ("What do you want to create?", box at about x=1250,y=763). Type a request plus the exact prompt, press Return.
4. Defaults (set once, gear icon at top of chat panel, then "Video defaults"): model Omni 1.2 Flash, 16:9, x1 output. They were already right. "Confirm before generating" is Always.
5. Duration: I did not set it. Writing "about 8 seconds, one output only, use this prompt exactly as written without rewriting it" got an 8 s clip. The agent replies "I'll generate 1 8-second 16:9 video ... costing 24 credits".
6. Click "Approve" (about x=1195,y=620). Do NOT click "Always approve in project" (not needed). Approve each request one at a time.
7. Queueing: send the next request right after approving the first (a second send is held at its own Approve prompt). I started two this way and both ran in parallel, not merged. Start the second with "Generate one more separate video ... as a brand new standalone video unrelated to the previous one".
8. Time: a clip shows in the grid in about 1-2 minutes (tile shows a percent while rendering).
9. Credits: click the round avatar at top right (about x=1368,y=31). It shows "N Google Flow credits" and the reset date. 1,050 before my work (derived), 1,002 after two clips and two 1080p upscales. Each 8 s Omni 1.2 Flash clip costs 24; upscale costs 0. Close the menu with the X. Do not touch "Visible watermarking" (it is off) or Upgrade.
10. Download: click the video tile (opens the editor), then the download arrow at top right (about x=1155,y=31). Options: 270p GIF, 720p original, 1080p Upscaled (free), 4K (needs Upgrade, do not click). Click 1080p (about y=155). A toast says upscaling takes minutes. The file lands in ~/Downloads in 1-4 minutes as "<clip title truncated>…_<8 hex>_1080p.mp4" (the name contains a Unicode ellipsis, so use a glob like `Stocking_neighborhood_food_pantr*_1080p.mp4`). Start only one upscale at a time.
11. Files come out 1920x1080, 24 fps, exactly 8.000 s, with a quiet AAC audio track (strip it).
12. Easy to mis-click: the grid's tiles sit under the chat panel; the avatar menu opens on a second click sometimes; the Gemini app (gemini.google.com) is out of videos until Dec 13 8:34 AM, so use Flow.
13. Reference images: not tested. I saw a "+" button in the chat box (likely attach), "Upload", "Create character" and "Characters" in the project, and a suggestion "Edit a video with Omni". Those are probably the way to keep a character or place consistent; check them before relying on it.
14. Remember to close your tab and leave Downloads clean (move only your own files).

## Image-conditioned modes (leg R2, 06:28; from Flow's own agent chat, not yet verified by a generation)
- Attach: chat box "+" opens an asset picker (tabs AI, Style, Images, Videos, Voices, Characters, Avatars, Uploads, plus "Upload media"); "Add to prompt" attaches the asset to the message. Project "+" (top) also has Upload, New collection, Create character, New scene.
- (a) Image from a layout reference: the agent says YES, "edit/render from your layout image keeping its composition", model Nano Banana 3 (also Nano Banana 2 Lite / 2.1), FREE (0 credits) per image. Project image default is 16:9, 2 outputs (ask for one output in the message; do not change settings).
- (b) Frames to video (image as first frame, 8 s): Omni 1.2 Flash 24 credits (720p; 8 at 360p); Veo 3.1 Lite 10 credits (720p). Model list in Video defaults: Omni 1.2 Flash, Veo 3.1 - Lite.
- (c) Ingredients/reference: up to 10 images on Omni 1.2 Flash, up to 3 on Veo 3.1 Lite; same 24 / 10 credits for 8 s 720p.
- VERIFIED 06:40: (a) works: upload greybox PNG, ask the chat agent for ONE image with the layout attached; Nano Banana 3 still came back in ~20 s, FREE, composition kept. (b) works: open the still, click Animate (start frame; optional End), prompt, settings chip shows Omni 1.2 Flash / 720p / 8 s / 24 credits, arrow submits; 1080p upscale free. 3 greybox shots cost 72 credits total.
- Upload from disk: the page has NO file input until you click "Upload media" (native dialog, unusable). Trick: javascript_tool patches HTMLInputElement.prototype.click so a type=file input is appended to the DOM (id cap_file_input), click Upload media, find "file-input" ref, then file_upload the PNG (works for files under the repo). First upload shows a "Rights to use this image" prompt (I agree); not shown again. Do NOT fetch from localhost (Chrome local-network permission hangs the page).
- Asset picker list reorders as items finish: re-screenshot before clicking an item.
