# Motion scenes (leg C)

Render, from video/:
- `node animation/render.mjs` renders every scene id listed in build/durations.json.
- `--only <id>` renders one scene.
- `--stale` renders only scenes whose clip is missing, whose length differs from durations.json, whose beats.json `onscreen` hash changed, or whose scene or lib files are newer than the clip.
- `--d <s>`, `--out <dir>` and `--no-beats` are for tests.

Scenes in the 5:45 AM story-first cut, all starting at their beat's start:
- m_before (b02): a stat card.
- m_match (b10, first part of the beat): the match unlocking. The count, the dollars and the meter always change on the same frame.
- m_rentday (b14): the vision close.
- m_close (b15): what is real, simulated and proposed, then the end card with the netlify URL and the repo URL.

m_glass and m_title exist but are not in the cut. The manifest drops ids that durations.json does not list.

Timing:
- Cue times come from build/voice/elevenlabs/<voice>/<beat>.align.final.json and are commented at the top of each timeline.
- Scenes are built with `tailOnly: true`, so a longer durations.json value only lengthens the closing hold and the cues stay locked to the words.
- A shorter value shrinks the holds proportionally. If that happens, check the sync.

On-screen text comes from script/beats.json `onscreen`, word for word. render.mjs injects it into the scene; per-visual `onscreen[<scene id>]` wins when present. m_close uses `headline` as the end-card wordmark, plus `tagline`, `details`, `repo_url` and `credits`.

Output:
- Every clip is h264, 1920x1080, yuv420p, tagged bt709, 30 fps, exact to the frame.
- Seek order is deterministic.
- Nothing essential sits in the bottom 230 px or the top-left 420x90.

Unattended use:
- One headless browser per run, closed in `finally`.
- If a scene fails (page error, timeout or ffmpeg error), the run prints `FAILED, previous clip kept`, removes the temp file, still renders the other scenes, and exits 1.
