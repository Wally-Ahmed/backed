# Motion scenes (leg C)

Render, from video/: `node animation/render.mjs` (all), `--only <id>`, or `--stale` (only scenes whose clip is missing, whose length differs from build/durations.json, whose beats.json `onscreen` hash changed, or whose scene/lib files are newer than the clip). `--d <s>` and `--out <dir>` are for tests.

- Pass 1 at 5:00 AM: all five clips, beats.json `onscreen` text verbatim (injected by render.mjs; scene defaults are the same strings).
- Pass 2 at 5:15 AM: m_before, m_glass and m_close cues retimed to the ElevenLabs narration pauses (silencedetect on build/voice/b01, b04, b14); m_close reveals simulated, then real, then proposed, in narration order, and the end card arrives with "Public demo, demo mode"; m_glass has a campaign token riding each connector; m_match's +$3 lands on the meter bar.
- Every clip: h264, 1920x1080, yuv420p, bt709 tagged (calendar header samples 16,47,31 against #12301f), 30 fps, exact to the frame. Seek order is deterministic (tested), `?d=` stretch tested (holds grow, moves keep speed).
- m_close end card carries "Narration: AI-generated voice." (sub-conductor request). m_glass ignores the extra `onscreen.labels` key (it repeats the lane labels).
- If narration lengths change after leg C has finished, run `node animation/render.mjs --stale`. If a beat's narration text changes a lot, the cue times in that scene (commented at the top of its timeline) may need moving.
- Unattended use: one headless browser per run, closed in `finally`; a scene that fails (page error, timeout, ffmpeg error) is reported as `FAILED, previous clip kept`, its temp file is removed, the other scenes still render, and the command exits 1. Tested 5:18 AM with a deliberately broken copy (error at load and mid-render).
- Reserved areas: nothing essential in the bottom 230 px or the top-left 420x90 (checked on final frames, 5:21 AM).
