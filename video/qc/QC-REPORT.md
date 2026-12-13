# Technical QC: backed-demo-plain-0524.mp4

Run Sun 12/13 about 5:30 AM: `WHISPER_MODEL=/Users/wally/Documents/School/system/voice/models/ggml-base.en.bin python3 qc/check.py out/backed-demo-plain-0524.mp4`

Result: 15 PASS, 0 FAIL, 0 WARN.

```
PASS  video codec H.264 High
PASS  pix_fmt yuv420p
PASS  1920x1080
PASS  30 fps constant (r=30/1 avg=30/1; 0 irregular frame intervals of 5160)
PASS  audio AAC 48 kHz stereo
PASS  moov atom at front (moov@36, mdat@188867)
PASS  duration 2:45-3:15 (172.07 s)
PASS  integrated loudness -14.1 LUFS
PASS  true peak -1.0 dBTP (exactly at the limit; no headroom)
PASS  no silence gaps > 2.5 s at -45 dB
PASS  narration audible in every beat (per-beat RMS -17.3 to -18.2 dB, beat starts from build/durations.json)
PASS  no black stretches >= 0.3 s
PASS  no frozen stretch > 6 s
PASS  whisper transcript vs narration: approx WER 5.9%
```

Whisper diffs are all benign: "Bilt" heard as "built" (Bilt is pronounced "built"), "five"/"three" as digits, "Whop" as "wap" (once), "dollars"/"percent" dropped because the normaliser strips "$"/"%", and "demo mode" at 2:46 (a word-level re-run of 2:43-2:52 hears "Public demo, demo mode at backed-bilt.netlify.app", so it is spoken). Print the transcript with `--transcript`.

Notes:
- The build log reports 5161 video frames against 5164 expected (0.1 s short at the end); audio and video both end at 172.07 s, so nothing is cut that matters.
- True peak sits exactly at -1.0; a re-encode or platform transcode can push it over. Consider -1.5 dBTP on the polish pass.
- Checked by eye, not by check.py: caption plates: none are cut off by the frame edge in the sampled frames. Plate placement over app text is in FACTCHECK.md findings 3, 8, 9.
- Caption timing: spot checks at 2:23 ("This access check is live"), 2:29 ("So, what is real") and 2:46 ("Public demo, demo mode") against the whisper segment times show the caption chunk on screen while those words are spoken (whisper segment times vs frames).

Not checked: voice quality and naturalness (nobody listened), music/voice balance by ear, every frame between the 2 s samples, colour/gamma on other players, how YouTube's transcode affects the small footnote text.

## Story cut 2 (out/backed-demo-story-cut2-0613.mp4)

Run Sun 12/13 about 6:15 AM: `WHISPER_MODEL=/Users/wally/Documents/School/system/voice/models/ggml-base.en.bin python3 qc/check.py out/backed-demo-story-cut2-0613.mp4 --tp-max=-1.5 --min-dur=150 --max-dur=175 --transcript`

Result: 15 PASS, 0 FAIL, 0 WARN.

| Check | Result | Value |
|---|---|---|
| Codec | PASS | H.264 High, yuv420p |
| Size, rate | PASS | 1920x1080, 30/1 constant (0 irregular intervals of 4723) |
| Audio | PASS | AAC 48 kHz stereo |
| Faststart | PASS | moov@36, mdat@169247 |
| Duration 2:30-2:55 | PASS | 157.47 s (2:37.5) |
| Integrated loudness | PASS | -14.3 LUFS |
| True peak <= -1.5 dBTP | PASS | -1.6 dBTP |
| Silence > 2.5 s at -45 dB | PASS | none |
| Narration in every beat | PASS | per-beat RMS -16.8 to -19.5 dB |
| Black frames | PASS | none |
| Frozen > 6 s | PASS | none |
| Whisper vs narration | PASS | about 6.5% WER, 13 diffs: digits spelled out, "Bilt" heard as built/build, "Bleecker" as "Bleaker", "Whop" as "wap", "points" as "point" at 0:54 (see FACTCHECK #9) |

check.py changes for this run: `--tp-max`, `--min-dur`, `--max-dur` flags; beat lengths are now read from build/seg/<id>.mp4. Caveat: the build/seg lengths add up to 162.1 s against the 157.5 s cut (b06's segment was rebuilt at 06:14 for cut 3, and dissolves overlap), so the per-beat RMS windows drift up to about 4.6 s by the end. Every beat still had speech. The beat boundaries in FACTCHECK come from the whisper timestamps instead.

Checked by eye, not by check.py: caption-plate cut-off at the frame edge (none), caption timing against the whisper segments (in step, except the picture leading the words at 0:02-0:06), footnote legibility (b09 fails, b13 passes at full size).

Not checked: voice quality and music balance by ear; every frame between the 2 s samples.
