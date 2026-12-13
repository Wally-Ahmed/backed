# edit/ (leg D compositor)

Run from `video/`:

- `sh edit/make.sh [--draft]` : durations, motion render (`node animation/render.mjs`), full build.
- `python3 edit/build.py durations` : writes `build/durations.json` (on-screen seconds per motion scene, incl. the 10-frame dissolve tail). Beat length = lead + narration wav + hold (story mode: lead 0.25 s / hold 0.8 s by default, overridable per beat in edl.json); without a wav, words/2.4 + 0.8 s. Wavs whose `text_sha256` does not match the current narration are ignored.
- `node animation/render.mjs --stale` : re-render motion scenes whose length changed (run after `durations`).
- `python3 edit/build.py all [--only bNN] [--draft]` : renders `build/seg/<beat>.mp4` (video only, cached by an input hash), builds one audio track (narration at beat start + lead, synthesized bed with swells and ducking, two-pass loudnorm to -14 LUFS, limiter so true peak <= -1.5 dBTP), assembles `out/backed-demo.mp4` via a temp file + rename, then prints ffprobe and loudness. `--only` re-renders one segment without assembling.
- `python3 edit/build.py verify` : ffprobe + loudness of the current output.
- `python3 edit/build.py remux` : re-mix the audio only (e.g. after changing `_audio`) and mux it onto the current output, video stream copied (~30 s).

If a segment must re-render although its inputs did not change (e.g. after editing build.py), delete `build/seg/<beat>.mp4.hash`, or bump `VERSION` in build.py to re-render all.

## Story mode (beats with `visuals`)

`script/beats.json` beat `visuals: [{source, from, badge?}]`: pictures in order; `from` is the fraction of the beat. Cuts snap to the earliest sentence start in [t-0.7, t+1.8] (ElevenLabs alignment), else the nearest word start. Sources: `c_*` capture, `m_*` motion scene (entered mid-beat on the beat clock), `t_*` designed text card from edl `_cards`, `stock:<id>` real stock footage via `assets/stock/manifest.json` (or a file path; any size/fps conformed to 1920x1080/30 by cover-crop, light warm grade, NO AI badge), anything else AI b-roll at `assets/broll/<id>.mp4` (cover-scaled, audio dropped, slow push-in, warm grade + real-camera pass = soften, grain, vignette; "ILLUSTRATIVE · AI-GENERATED" badge whenever it is on screen, including through dissolves). Missing b-roll falls back per `script/broll.json` `fallback` (or edl `_fallback`). 10-frame dissolves between pictures and between beats.

`edl.json` per beat: `lead`, `hold`, `extra`, `note_pos` (tr | tr2 | tl2 | bc), `visuals_list` (override the picture list; entries may carry `at` seconds instead of `from`), and `visuals.<source>`:
- b-roll / stock: `in`, `out`, `parts`, `align_end`, `min_speed` (default 0.9), `push`, `anchor` [x, y] fractions of the slack + `base_z` (punch-in that keeps a corner out of frame), `no_warm` (AI clip: real-camera pass only), `warm` (stock: a touch warmer). A range shorter than its slot plays at 0.9 and holds its last frame.
- capture: `parts` [{in, out, speed}] in source seconds; `card` {box: [x, y, w, h], width} or keyframes [{t, box}] = crop that region and hold it up centered on the forest backdrop (max 756 px tall); or `zooms` [{t0, t1, z, cx, cy, ramp, hold_out, pad}] for full-frame punch-ins.

`_audio`: `bed` (music file, looped/trimmed to length, 3 s fade out; default assets/music/bed-warm.wav, synthesized pad 8 dB lower if missing), `bed_db`, `duck_ratio` (sidechain under the narration), `swells` [{beat, at (fraction or s), dur, db}]. Final loudness: two-pass loudnorm -14 LUFS, then alimiter 0.66 so true peak stays under -1.5 dBTP.

## Legacy mode (beats with a single `source`)

Used by the plain cut: `parts`, `zooms`, `callouts`, `broll` cutaways, captures framed at 80% on the backdrop.

Env: `EDIT_WORKERS` (default 1, in-process).
