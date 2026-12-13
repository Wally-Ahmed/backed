#!/usr/bin/env python3
"""Technical QC for the Backed demo cut. Usage: python3 qc/check.py <video.mp4> [--no-whisper] [--transcript] [--tp-max=-1.5] [--min-dur=150] [--max-dur=175]
Set WHISPER_MODEL=<ggml model path> for the transcript check. Caption-plate cut-off and caption timing are checked by eye, not here.
Prints PASS/FAIL/WARN/INFO lines. Read-only; temp files go to $TMPDIR."""
import json, os, re, subprocess, sys, tempfile, math

VIDEO_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
res = []

def out(status, name, detail=""):
    line = f"{status:5} {name}" + (f": {detail}" if detail else "")
    print(line, flush=True); res.append((status, name))

def run(cmd):
    p = subprocess.run(cmd, capture_output=True, text=True)
    return p.stdout + p.stderr

def main():
    if len(sys.argv) < 2:
        print(__doc__); sys.exit(2)
    global TPMAX
    TPMAX = float(next((a.split("=")[1] for a in sys.argv if a.startswith("--tp-max=")), "-1.0"))
    lo_d = float(next((a.split("=")[1] for a in sys.argv if a.startswith("--min-dur=")), "165"))
    hi_d = float(next((a.split("=")[1] for a in sys.argv if a.startswith("--max-dur=")), "195"))
    v = sys.argv[1]; use_whisper = "--no-whisper" not in sys.argv
    pr = json.loads(run(["ffprobe", "-v", "error", "-print_format", "json", "-show_streams", "-show_format", v]))
    vs = [s for s in pr["streams"] if s["codec_type"] == "video"][0]
    aus = [s for s in pr["streams"] if s["codec_type"] == "audio"]
    dur = float(pr["format"]["duration"])
    out("PASS" if vs["codec_name"] == "h264" and vs.get("profile") == "High" else "FAIL", "video codec H.264 High", f'{vs["codec_name"]} {vs.get("profile")}')
    out("PASS" if vs["pix_fmt"] == "yuv420p" else "FAIL", "pix_fmt yuv420p", vs["pix_fmt"])
    out("PASS" if (vs["width"], vs["height"]) == (1920, 1080) else "FAIL", "1920x1080", f'{vs["width"]}x{vs["height"]}')
    cfr = vs["r_frame_rate"] == "30/1" and vs["avg_frame_rate"] == "30/1"
    out("PASS" if cfr else "FAIL", "30 fps constant", f'r={vs["r_frame_rate"]} avg={vs["avg_frame_rate"]}')
    # frame timestamp regularity
    ts = run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "packet=pts_time", "-of", "csv=p=0", v]).split()
    ts = sorted(float(t) for t in ts if re.match(r"^[0-9.]+$", t))
    d = [round(b - a, 4) for a, b in zip(ts, ts[1:])]
    irregular = [x for x in d if abs(x - 1 / 30) > 0.002]
    out("PASS" if not irregular else "FAIL", "frame intervals constant 1/30 s", f"{len(irregular)} irregular of {len(d)}")
    if aus:
        a = aus[0]
        ok = a["codec_name"] == "aac" and a["sample_rate"] == "48000" and a["channels"] == 2
        out("PASS" if ok else "FAIL", "audio AAC 48 kHz stereo", f'{a["codec_name"]} {a["sample_rate"]} {a["channels"]}ch')
    else:
        out("FAIL", "audio stream present")
    head = open(v, "rb").read(2_000_000)
    mo, md = head.find(b"moov"), head.find(b"mdat")
    out("PASS" if mo != -1 and (md == -1 or mo < md) else "FAIL", "moov atom at front (faststart)", f"moov@{mo} mdat@{md}")
    out("PASS" if lo_d <= dur <= hi_d else "FAIL", f"duration {lo_d:.0f}-{hi_d:.0f} s", f"{dur:.2f}s")

    # loudness
    lo = run(["ffmpeg", "-hide_banner", "-nostats", "-i", v, "-af", "ebur128=peak=true", "-f", "null", "-"])
    I = re.findall(r"I:\s+(-?[\d.]+) LUFS", lo); TP = re.findall(r"Peak:\s+(-?[\d.]+) dBFS", lo)
    if I:
        i = float(I[-1]); out("PASS" if -16 <= i <= -13 else "FAIL", "integrated loudness -16..-13 LUFS", f"{i}")
    if TP:
        tp = float(TP[-1]); out("PASS" if tp <= TPMAX else "FAIL", f"true peak <= {TPMAX} dBTP", f"{tp}")
    sd = run(["ffmpeg", "-hide_banner", "-nostats", "-i", v, "-af", "silencedetect=n=-45dB:d=2.5", "-f", "null", "-"])
    sil = re.findall(r"silence_start: ([\d.]+).*?\n.*?silence_end: ([\d.]+) \| silence_duration: ([\d.]+)", sd, re.S)
    out("PASS" if not sil else "FAIL", "no silence gaps > 2.5 s (-45 dB)", "; ".join(f"{s}-{e}" for s, e, _ in sil) or "none")

    # per-beat RMS
    durs = json.load(open(os.path.join(VIDEO_DIR, "build/durations.json")))
    beats = json.load(open(os.path.join(VIDEO_DIR, "script/beats.json")))["beats"]
    t = 0.0; quiet = []
    for b in beats:
        seg = os.path.join(VIDEO_DIR, "build/seg", b["id"] + ".mp4")
        if os.path.exists(seg):
            L = float(json.loads(run(["ffprobe", "-v", "error", "-print_format", "json", "-show_format", seg]))["format"]["duration"])
        elif b.get("source") in durs:
            L = durs[b["source"]]
        else:
            print(f"INFO  beat {b['id']}: no build/seg file or duration; per-beat RMS stops here"); break
        st = run(["ffmpeg", "-hide_banner", "-nostats", "-ss", f"{t:.2f}", "-t", f"{L:.2f}", "-i", v, "-af", "astats=metadata=0", "-vn", "-f", "null", "-"])
        rms = re.findall(r"RMS level dB:\s+(-?[\d.inf]+)", st)
        r = float(rms[-1]) if rms and rms[-1] not in ("-inf", "inf") else -99
        print(f"INFO  beat {b['id']} {b['source']} start {t:6.2f}s len {L:5.2f}s RMS {r:.1f} dB")
        if r < -35: quiet.append(b["id"])
        b["_start"] = t; t += L
    out("PASS" if not quiet else "FAIL", "narration audible in every beat (RMS > -35 dB)", ",".join(quiet) or "all beats")

    # picture
    bd = run(["ffmpeg", "-hide_banner", "-nostats", "-i", v, "-vf", "blackdetect=d=0.3:pix_th=0.10", "-an", "-f", "null", "-"])
    blk = re.findall(r"black_start:([\d.]+) black_end:([\d.]+)", bd)
    out("PASS" if not blk else "FAIL", "no black stretches >= 0.3 s", "; ".join(f"{a}-{b}" for a, b in blk) or "none")
    fz = run(["ffmpeg", "-hide_banner", "-nostats", "-i", v, "-vf", "freezedetect=n=0.001:d=6", "-an", "-f", "null", "-"])
    fr = re.findall(r"freeze_start: ([\d.]+).*?freeze_duration: ([\d.]+)", fz, re.S)
    out("PASS" if not fr else "WARN", "no frozen stretch > 6 s (check if deliberate)", "; ".join(f"{s}s for {d}s" for s, d in fr) or "none")

    # whisper transcript vs narration
    if use_whisper and subprocess.run(["which", "whisper-cli"], capture_output=True).returncode == 0:
        models = [p for p in [os.environ.get("WHISPER_MODEL", "")] + [os.path.expanduser(x) for x in (
            "~/.cache/whisper/ggml-base.en.bin", "~/.cache/whisper/ggml-small.en.bin", "/opt/homebrew/share/whisper-cpp/ggml-base.en.bin",
            "~/whisper.cpp/models/ggml-base.en.bin")] if p and os.path.exists(p)]
        if not models:
            out("INFO", "whisper", "no ggml model found; set WHISPER_MODEL=<path>")
        else:
            tmp = tempfile.mkdtemp(); wav = os.path.join(tmp, "a.wav")
            run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", v, "-ar", "16000", "-ac", "1", wav])
            run(["whisper-cli", "-m", models[0], "-f", wav, "-oj", "-of", os.path.join(tmp, "t"), "-np"])
            try:
                js = json.load(open(os.path.join(tmp, "t.json")))
                segs = js.get("transcription", [])
                hyp = " ".join(s["text"] for s in segs)
                norm = lambda s: re.sub(r"[^a-z0-9 ]", " ", s.lower().replace(",", "")).split()
                ref = norm(" ".join(b["narration"] for b in beats)); h = norm(hyp)
                import difflib
                sm = difflib.SequenceMatcher(None, ref, h)
                errs = [(op, " ".join(ref[a:b]), " ".join(h[c:d])) for op, a, b, c, d in sm.get_opcodes() if op != "equal"]
                wer = sum(max(b - a, d - c) for op, a, b, c, d in sm.get_opcodes() if op != "equal") / max(1, len(ref))
                out("PASS" if wer < 0.08 else "WARN", "whisper transcript vs narration", f"approx WER {wer:.1%}, {len(errs)} diffs")
                for e in errs[:40]: print(f"INFO    diff {e[0]}: script='{e[1]}' heard='{e[2]}'")
                if "--transcript" in sys.argv:
                    for s_ in segs: print(f'INFO    [{s_["timestamps"]["from"]} --> {s_["timestamps"]["to"]}] {s_["text"]}')
            except Exception as ex:
                out("WARN", "whisper", f"failed: {ex}")
            finally:
                import shutil; shutil.rmtree(tmp, ignore_errors=True)
    n_fail = sum(1 for s, _ in res if s == "FAIL")
    print(f"SUMMARY {n_fail} FAIL, {sum(1 for s,_ in res if s=='WARN')} WARN, {sum(1 for s,_ in res if s=='PASS')} PASS")

if __name__ == "__main__":
    main()
