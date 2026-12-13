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

## Final

### Fallback: out/backed-demo-final.mp4 (written 06:55)

I ran check.py with `--tp-max=-1.5 --no-whisper` and did no frame review, as the sub-conductor asked. Result: 14 PASS, 0 FAIL.

| Check | Value |
|---|---|
| Video | H.264 High, yuv420p, 1920x1080, constant 30 fps, 0 irregular intervals of 4639 |
| Audio | AAC 48 kHz stereo |
| Faststart | moov@36 |
| Duration | 154.67 s |
| Loudness | -14.4 LUFS |
| True peak | -2.0 dBTP |
| Silence over 2.5 s | none |
| Black frames | none |
| Frozen stretch over 6 s | none |

Whisper was skipped because script/beats.json now holds the final-2 narration, not this cut's. The per-beat RMS rows are approximate for the same reason.

check.py change: the per-beat RMS check now stops with an INFO line when a beat has no build/seg file or duration. Before, it raised a KeyError on the final-2 `stock:` sources.

## Final 2 (out/backed-demo-final2.mp4)

Command run at 07:09 AM: `WHISPER_MODEL=... python3 qc/check.py out/backed-demo-final2.mp4 --tp-max=-1.5 --min-dur=150 --max-dur=175 --transcript`

Result: 14 PASS, 1 FAIL. The FAIL is a false alarm; see the per-beat narration row.

| Check | Result |
|---|---|
| Video | PASS: H.264 High, yuv420p, 1920x1080, constant 30 fps (0 irregular intervals of 4583) |
| Audio | PASS: AAC 48 kHz stereo |
| Faststart | PASS: moov@36 |
| Duration | PASS: 152.80 s |
| Loudness | PASS: -14.5 LUFS |
| True peak | PASS: -2.4 dBTP |
| Silence over 2.5 s | PASS: none |
| Black, frozen | PASS: none |
| Whisper vs narration | PASS: about 3.3% word error rate, 11 harmless diffs |
| Per-beat narration RMS | FAIL on b15, false alarm. The build/seg lengths add up to 158.1 s against the 152.8 s cut, so the b15 window starts at 150.96 s and only covers the silent tail. Whisper hears "Backed. Your points, your block." in full. |

Music (my scratch helper; momentary loudness in 10 s windows; "floor" is the quietest 5%, which falls in voice pauses):

| Window | Voice | Pause floor | Reading |
|---|---|---|---|
| 0:10-0:40 (opening, b00-b03) | -12.3 to -13.4 | -25.2 to -28.1 | music on |
| 0:40-1:30 | -12.8 to -13.8 | about -146 | no music |
| 1:30-2:00 (match peak, b09+3 s to b11) | -13.4 to -13.8 | -24.2 to -25.3 | music on |
| 2:00-2:10 | -12.8 | -146 | no music |
| 2:20-2:30 (close, b14-b15) | -14.6 | -24.9 | music on |

- Music is present only in the three intended windows; elsewhere it is digital silence.
- In voice pauses the un-ducked bed sits about 11-15 dB under the voice. The edl sets bed_db -5 with duck_ratio 2.6.
- While the voice is speaking, the bed is ducked further, but its level cannot be separated from a mixed file. So the "at least 18 dB under the voice while speaking" rule is NOT VERIFIED.
- To verify it: render the ducked bed stem alone and measure it against the voice stem. Or, if the 18 dB is meant to hold in the pauses too, lower bed_db by about 4-6 dB.

Not checked: listening by ear.
