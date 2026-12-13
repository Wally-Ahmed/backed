#!/usr/bin/env python3
"""Backed demo video compositor (leg D).

Usage (from video/):
  python3 edit/build.py durations
  python3 edit/build.py all [--only <beat id>] [--draft] [--root <dir>]

Design: every beat is rendered by a Python frame pipeline (ffmpeg decodes the
source clip to raw RGB at 30 fps 1920x1080, PIL/numpy apply the edit: parts and
speed, eased zoom, callouts, captions, badge, note; ffmpeg encodes the segment).
Segments are video only. One audio track is built for the whole timeline and
muxed at the end. Timing is frame-quantized: beat k starts at the sum of the
frame counts of beats before it, so narration offsets never drift.
Section-boundary dissolves are done at assembly by rendering the outgoing beat
with a short tail and blending it over the first frames of the incoming beat,
so the timeline length never changes.
"""
import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import time
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image, ImageDraw, ImageFont

VERSION = "legD-10"
W, H, FPS = 1920, 1080, 30
FRAME_BYTES = W * H * 3
DISSOLVE_FRAMES = 10
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# app palette (src/styles/tokens.css)
FOREST_900 = (18, 48, 31)
FOREST_700 = (30, 77, 51)
GOLD_500 = (212, 162, 42)
GOLD_100 = (247, 236, 201)
PAPER = (243, 244, 236)

SANS = "/System/Library/Fonts/SFNS.ttf"
SERIF = "/System/Library/Fonts/Palatino.ttc"
FALLBACK = "/System/Library/Fonts/Avenir Next.ttc"

# bed loudness (LUFS) when there is no narration
BED_ONLY_LUFS = -26.0

DEFAULT_ORDER = [  # used only when script/beats.json is missing
    (1, "motion", "m_before"), (1, "capture", "c_discover"), (2, "capture", "c_start"),
    (3, "capture", "c_review"), (3, "motion", "m_glass"), (3, "motion", "m_match"),
    (4, "capture", "c_pantry"), (4, "capture", "c_give"), (4, "capture", "c_bag"),
    (4, "capture", "c_funded"), (5, "motion", "m_rentday"), (5, "capture", "c_calc"),
    (5, "capture", "c_whop"), (6, "motion", "m_close"),
]


def font(size, weight="Semibold"):
    try:
        f = ImageFont.truetype(SANS, size)
        f.set_variation_by_name(weight)
        return f
    except Exception:
        idx = {"Bold": 0, "Semibold": 2, "Medium": 5, "Regular": 7, "Heavy": 8}.get(weight, 2)
        return ImageFont.truetype(FALLBACK, size, index=idx)


def serif(size):
    try:
        return ImageFont.truetype(SERIF, size, index=1)  # Palatino Bold
    except Exception:
        return font(size, "Bold")


# ---------------------------------------------------------------- inputs

def P(*a):
    return os.path.join(ROOT, *a)


def load_json(path, default=None):
    try:
        with open(path) as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def load_beats():
    data = load_json(P("script", "beats.json"))
    if data and data.get("beats"):
        return data["beats"], False
    beats = []
    for i, (sec, kind, src) in enumerate(DEFAULT_ORDER, 1):
        beats.append({"id": "b%02d" % i, "section": sec, "kind": kind, "source": src,
                      "narration": "Placeholder narration for %s while the script is being written." % src,
                      "captions": ["Placeholder caption for %s" % src], "badge": None, "note": None})
    return beats, True


def clip_index():
    """source id -> {path, duration, events} from capture and motion manifests."""
    idx = {}
    for sub in ("capture", "motion"):
        man = load_json(P("build", sub, "manifest.json"), {}) or {}
        for c in man.get("clips", man.get("scenes", [])) or []:
            cid = c.get("id")
            if not cid:
                continue
            path = c.get("path") or os.path.join("build", sub, cid + ".mp4")
            if not os.path.isabs(path):
                cand = [P(path), P("build", sub, os.path.basename(path))]
                path = next((p for p in cand if os.path.exists(p)), cand[0])
            idx[cid] = {"path": path, "duration": c.get("duration"), "events": c.get("events", [])}
        # clips on disk that the manifest does not list yet
        d = P("build", sub)
        if os.path.isdir(d):
            for fn in os.listdir(d):
                if fn.endswith(".mp4") and fn[:-4] not in idx and "." not in fn[:-4] and not fn.startswith("_"):
                    idx[fn[:-4]] = {"path": os.path.join(d, fn), "duration": None, "events": []}
    return idx


def voice_index():
    """beat id -> {path, duration}; lengths always probed from the files on disk."""
    man = load_json(P("build", "voice", "manifest.json"), {}) or {}
    paths = {}
    beats_now, _ = load_beats()
    narr = {b["id"]: b.get("narration", "") for b in beats_now}
    for b in man.get("beats", []) or []:
        tsha = b.get("text_sha256")
        if tsha and b["id"] in narr and hashlib.sha256(narr[b["id"]].encode("utf-8")).hexdigest() != tsha:
            continue  # stale wav for an older script
        path = b.get("path") or os.path.join("build", "voice", b["id"] + ".wav")
        if not os.path.isabs(path):
            cand = [P(path), P("build", "voice", os.path.basename(path))]
            path = next((p for p in cand if os.path.exists(p)), cand[0])
        paths[b["id"]] = path
    d = P("build", "voice")
    if os.path.isdir(d) and not man.get("beats"):
        for fn in os.listdir(d):
            if fn.endswith(".wav") and fn[:-4] not in paths and re.match(r"^b\d+$", fn[:-4]):
                paths[fn[:-4]] = os.path.join(d, fn)
    out = {}
    for bid, path in paths.items():
        if os.path.exists(path):
            dur = probe_duration(path)
            if dur:
                st = os.stat(path)
                out[bid] = {"path": path, "duration": float(dur), "sig": "%d|%d" % (st.st_size, int(st.st_mtime))}
    return out


BROLL_BADGE = "ILLUSTRATIVE \u00b7 AI-GENERATED"


def broll_for(beat_id, e):
    """cutaways for a beat: edl 'broll' list overrides script/broll.json. Missing files are skipped."""
    shots = e.get("broll")
    if shots is None:
        data = load_json(P("script", "broll.json"), {}) or {}
        shots = [dict(s) for s in data.get("shots", []) if s.get("beat") == beat_id]
    out = []
    for sh in shots:
        path = P("assets", "broll", sh["id"] + ".mp4")
        if os.path.exists(path):
            st = os.stat(path)
            out.append({"id": sh["id"], "path": path, "at": sh.get("at", 0),
                        "dur": float(sh.get("seconds_used", sh.get("dur", 3))),
                        "in": float(sh.get("in", 0)), "sig": "%d|%d" % (st.st_size, int(st.st_mtime))})
    return out


def probe_duration(path):
    try:
        r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                            "-of", "default=nw=1:nk=1", path], capture_output=True, text=True)
        return float(r.stdout.strip())
    except Exception:
        return None


def beat_seconds(beat, voice):
    v = voice.get(beat["id"])
    if v:
        return v["duration"] + 0.5
    words = len((beat.get("narration") or "").split())
    return words / 2.4 + 0.8


def timeline(beats, voice, edl):
    """frame counts per beat. With narration: lead + wav + hold (edl 'lead' default 0.25 s,
    'hold' default 0.8 s in story mode / 0.25 s legacy); 'min_len' and 'extra' still apply."""
    tl = []
    start = 0
    for b in beats:
        e = edl.get(b["id"], {})
        if e.get("visuals_list"):
            b["visuals"] = e["visuals_list"]  # edit override of the picture list
        story = bool(b.get("visuals"))
        lead = float(e.get("lead", 0.25))
        b["_lead"] = lead
        v = voice.get(b["id"])
        if v:
            sec = lead + v["duration"] + float(e.get("hold", 0.8 if story else 0.25))
        else:
            sec = beat_seconds(b, voice) + (lead - 0.25)
        sec = max(sec, float(e.get("min_len", 0))) + float(e.get("extra", 0))
        n = int(round(sec * FPS))
        tl.append({"beat": b, "frames": n, "start": start})
        start += n
    return tl


# ---------------------------------------------------------------- overlays

def wrap(text, f, maxw, draw):
    words = text.split()
    lines, cur = [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if draw.textlength(t, font=f) <= maxw or not cur:
            cur = t
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


_dummy = ImageDraw.Draw(Image.new("RGB", (8, 8)))


def wrap_balanced(text, f, maxw):
    """greedy wrap; when it gives 2 lines, pick the split that balances them (no orphans)."""
    lines = wrap(text, f, maxw, _dummy)
    if len(lines) != 2:
        return lines
    words = text.split()
    best = None
    for k in range(1, len(words)):
        a, b = " ".join(words[:k]), " ".join(words[k:])
        wa, wb = _dummy.textlength(a, font=f), _dummy.textlength(b, font=f)
        if max(wa, wb) > maxw:
            continue
        sc = max(wa, wb)
        if best is None or sc < best[0]:
            best = (sc, [a, b])
    return best[1] if best else lines


def caption_png(text):
    """RGBA image of the caption plate; returns (img, x, y)."""
    size = 44
    f = font(size, "Semibold")
    maxw = 1500
    lines = wrap_balanced(text, f, maxw)
    while len(lines) > 2 and size > 40:
        size -= 2
        f = font(size, "Semibold")
        lines = wrap_balanced(text, f, maxw + 120)
    lh = int(size * 1.32)
    tw = max(_dummy.textlength(l, font=f) for l in lines)
    padx, pady = 34, 20
    pw, ph = int(tw + 2 * padx), int(lh * len(lines) + 2 * pady - (lh - size) + 6)
    img = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, pw - 1, ph - 1], radius=18, fill=FOREST_900 + (226,))
    y = pady - 2
    for l in lines:
        lw = d.textlength(l, font=f)
        d.text(((pw - lw) / 2, y), l, font=f, fill=(255, 255, 255, 255))
        y += lh
    x = (W - pw) // 2
    yb = H - 56 - ph
    return img, x, yb


def badge_png(text):
    f = font(25, "Bold")
    label = text.upper()
    spacing = 2.2
    tw = sum(_dummy.textlength(c, font=f) for c in label) + spacing * (len(label) - 1)
    dotw = 22
    pw, ph = int(tw + 44 + dotw), 48
    img = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    live = "LIVE" in label
    d.rounded_rectangle([0, 0, pw - 1, ph - 1], radius=24, fill=FOREST_900 + (232,),
                        outline=GOLD_500 + (255,), width=2)
    dot = (226, 84, 64, 255) if live else GOLD_500 + (255,)
    d.ellipse([20, ph / 2 - 6, 32, ph / 2 + 6], fill=dot)
    x = 20 + dotw
    for c in label:
        d.text((x, 9), c, font=f, fill=GOLD_100 + (255,))
        x += d.textlength(c, font=f) + spacing
    return img, 40, 30


def note_png(text, framed=False):
    if framed:
        return note_top_png(text)
    f = font(27, "Medium")
    lines = wrap(text, f, 1400, _dummy)[:2]
    lh = 36
    tw = max(_dummy.textlength(l, font=f) for l in lines)
    pw, ph = int(tw + 40), lh * len(lines) + 16
    img = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, pw - 1, ph - 1], radius=12, fill=(10, 24, 16, 218))
    y = 7
    for l in lines:
        lw = d.textlength(l, font=f)
        d.text(((pw - lw) / 2, y), l, font=f, fill=(232, 238, 230, 255))
        y += lh
    x = (W - pw) // 2
    # sits above the tallest (2 line) caption plate
    yb = H - 56 - 152 - 14 - ph
    return img, x, yb


def note_top_png(text, plate=False):
    """footnote in the dark top margin above the framed capture, right of the badge."""
    size = 25
    maxw = W - 40 - 470
    while True:
        f = font(size, "Medium")
        lines = wrap_balanced(text, f, maxw)
        if len(lines) <= 2 or size <= 20:
            break
        size -= 1
    lines = lines[:2]
    lh = int(size * 1.3)
    tw = max(_dummy.textlength(l, font=f) for l in lines)
    pw, ph = int(tw + 28), lh * len(lines) + 12
    img = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if plate:
        d.rounded_rectangle([0, 0, pw - 1, ph - 1], radius=12, fill=(10, 24, 16, 222))
    y = 5
    for l in lines:
        lw = d.textlength(l, font=f)
        d.text((pw - 14 - lw, y), l, font=f, fill=(226, 234, 224, 255))
        y += lh
    x = W - 40 - pw + 14
    yb = 30 if plate else max(4, (FRAME_Y - 4 - ph) // 2)
    if plate:
        x = W - 40 - pw
    return img, x, yb


def placeholder_frame(beat):
    img = Image.new("RGB", (W, H), FOREST_700)
    d = ImageDraw.Draw(img)
    for i in range(0, H, 4):  # soft vertical gradient
        a = i / H
        c = tuple(int(FOREST_700[k] * (1 - a) + FOREST_900[k] * a) for k in range(3))
        d.line([(0, i), (W, i + 3)], fill=c, width=4)
    d.rounded_rectangle([560, 330, 1360, 650], radius=28, outline=GOLD_500, width=3)
    t1 = "%s  /  %s" % (beat["id"], beat.get("source", "?"))
    f1 = serif(64)
    d.text(((W - d.textlength(t1, font=f1)) / 2, 390), t1, font=f1, fill=PAPER)
    f2 = font(34, "Medium")
    t2 = "clip pending (%s)" % beat.get("kind", "clip")
    d.text(((W - d.textlength(t2, font=f2)) / 2, 500), t2, font=f2, fill=GOLD_100)
    return img


# capture framing: the screen sits on a forest backdrop, below the badge row,
# so the badge never covers the app header and captions cover less UI.
FRAME_W, FRAME_H = 1536, 864
FRAME_X, FRAME_Y = (W - FRAME_W) // 2, 98
FRAME = {}


def frame_assets():
    if FRAME:
        return
    bg = Image.new("RGB", (W, H), FOREST_900)
    d = ImageDraw.Draw(bg)
    for yy in range(H):
        a = yy / H
        c = tuple(int(FOREST_900[k] * (1 - a * 0.35) + FOREST_700[k] * a * 0.35) for k in range(3))
        d.line([(0, yy), (W, yy)], fill=c)
    sh = Image.new("L", (W, H), 0)
    ImageDraw.Draw(sh).rounded_rectangle([FRAME_X - 4, FRAME_Y + 6, FRAME_X + FRAME_W + 4, FRAME_Y + FRAME_H + 14],
                                         radius=22, fill=110)
    from PIL import ImageFilter
    sh = sh.filter(ImageFilter.GaussianBlur(18))
    bg.paste(Image.new("RGB", (W, H), (4, 14, 8)), (0, 0), sh)
    ImageDraw.Draw(bg).rounded_rectangle([FRAME_X - 2, FRAME_Y - 2, FRAME_X + FRAME_W + 1, FRAME_Y + FRAME_H + 1],
                                         radius=17, outline=GOLD_500, width=2)
    m = Image.new("L", (FRAME_W, FRAME_H), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, FRAME_W - 1, FRAME_H - 1], radius=16, fill=255)
    FRAME["bg"], FRAME["mask"] = bg, m


# ---------------------------------------------------------------- edit math

def smooth(x):
    x = min(1.0, max(0.0, x))
    return x * x * x * (x * (x * 6 - 15) + 10)  # smootherstep


def build_timemap(e, clip_dur, n_frames, beat_id, log, no_speed=False):
    """list of source times (or None = hold last) for each output frame."""
    parts = e.get("parts")
    if not parts:
        a = 0.0
        b = clip_dur if clip_dur else n_frames / FPS
        L = n_frames / FPS
        speed = 1.0
        if clip_dur and (b - a) > L + 0.05 and no_speed:
            log.append("%s: motion scene %.2fs > beat %.2fs, tail trimmed (re-render at durations.json)" % (beat_id, b - a, L))
        elif clip_dur and (b - a) > L + 0.05:
            speed = min(2.5, (b - a) / L)
            log.append("%s: no EDL, clip %.1fs > beat %.1fs, uniform %.2fx%s" % (
                beat_id, b - a, L, ", tail trimmed" if (b - a) / L > 2.5 else ""))
        parts = [{"in": a, "out": b, "speed": speed}]
    seq = []  # (out_start, out_end, in, speed)
    t = 0.0
    for p in parts:
        a, b, s = float(p["in"]), float(p["out"]), float(p.get("speed", 1.0))
        dur = (b - a) / s
        seq.append((t, t + dur, a, s))
        t += dur
    times = []
    for i in range(n_frames):
        u = i / FPS
        st = None
        for (o0, o1, a, s) in seq:
            if o0 <= u < o1:
                st = a + (u - o0) * s
                break
        times.append(st)
    return times


def zoom_at(e, u):
    """(z, cx, cy) at beat time u. Zooms ease in from identity, or pan straight from the
    previous zoom when they touch (t0 <= previous t1 + 0.05); hold_out keeps the last one."""
    ID = (1.0, W / 2, H / 2)
    zs = sorted(e.get("zooms", []), key=lambda q: float(q["t0"]))
    state = ID
    for i, zm in enumerate(zs):
        t0, t1 = float(zm["t0"]), float(zm["t1"])
        if u < t0:
            break
        ramp = max(0.05, float(zm.get("ramp", 0.6)))
        tgt = (float(zm["z"]), float(zm["cx"]), float(zm["cy"]))
        nxt = zs[i + 1] if i + 1 < len(zs) else None
        c_next = nxt is not None and float(nxt["t0"]) <= t1 + 0.05
        c_prev = i > 0 and t0 <= float(zs[i - 1]["t1"]) + 0.05
        start = (float(zs[i - 1]["z"]), float(zs[i - 1]["cx"]), float(zs[i - 1]["cy"])) if c_prev else ID
        if u > t1 and not zm.get("hold_out"):
            state = tgt if c_next else ID
            continue
        k = smooth((u - t0) / ramp)
        st = tuple(start[j] + (tgt[j] - start[j]) * k for j in range(3))
        if not zm.get("hold_out") and not c_next:
            ko = smooth((t1 - u) / ramp)
            st = tuple(ID[j] + (st[j] - ID[j]) * ko for j in range(3))
        state = st
    return state


def crop_box(z, cx, cy, pad=0):
    w, h = W / z, H / z
    x0 = min(max(cx - w / 2, 0), W - w)
    y0 = min(max(cy - h / 2, 0), H - h + pad)
    return x0, y0, w, h


# ---------------------------------------------------------------- segment

AI_LOOK = ("eq=brightness=0.045:gamma=1.10:saturation=1.07,"
           "colorbalance=rs=0.05:gs=0.012:bs=-0.06:rm=0.045:gm=0.01:bm=-0.045:rh=0.02:bh=-0.02,"
           "gblur=sigma=0.6,noise=alls=5:allf=t,vignette=PI/5")  # warm grade + real-camera pass
CAMERA_LOOK = "gblur=sigma=0.6,noise=alls=5:allf=t,vignette=PI/5"  # real-camera pass only (already-warm AI clips)
STOCK_LOOK = "eq=brightness=0.02:gamma=1.04:saturation=1.03,colorbalance=rs=0.025:bs=-0.03:rm=0.02:bm=-0.02"


class Decoder:
    def __init__(self, path, start=0.0, fill=False, look=None):
        self.proc = None
        self.idx = -1
        self.frame = None
        self.eof = False
        if path:
            vf = ("fps=%d,scale=%d:%d:force_original_aspect_ratio=decrease,"
                  "pad=%d:%d:(ow-iw)/2:(oh-ih)/2:color=0x12301f,setsar=1,format=rgb24") % (FPS, W, H, W, H)
            if fill:
                vf = ("fps=%d,scale=%d:%d:force_original_aspect_ratio=increase,crop=%d:%d,"
                      "setsar=1,format=rgb24") % (FPS, W, H, W, H)
                if look:
                    vf = vf.replace("setsar=1,", "setsar=1,format=yuv420p," + look + ",")
            self.proc = subprocess.Popen(
                ["ffmpeg", "-v", "error", "-ss", "%.3f" % start, "-i", path, "-vf", vf,
                 "-an", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                stdout=subprocess.PIPE, stdin=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            self.base = start

    def get(self, t):
        """frame at source time t (monotonic non-decreasing calls)."""
        if self.proc is None:
            return self.frame
        if t is None and self.frame is not None:
            return self.frame  # hold the last frame of the cut, not the end of the file
        target = int(round((t - self.base) * FPS)) if t is not None else 0
        while self.idx < target and not self.eof:
            buf = self.proc.stdout.read(FRAME_BYTES)
            if len(buf) < FRAME_BYTES:
                self.eof = True
                break
            self.frame = buf
            self.idx += 1
        return self.frame

    def close(self):
        if self.proc:
            self.proc.stdout.close()
            self.proc.kill()
            self.proc.wait()


def encoder(path, draft, final=False, audio=None, total_frames=None):
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
           "-s", "%dx%d" % (W, H), "-r", str(FPS), "-i", "-"]
    if audio:
        cmd += ["-i", audio]
    if final:
        cmd += ["-c:v", "libx264", "-profile:v", "high", "-preset", "faster" if draft else "medium",
                "-crf", "20" if draft else "18", "-pix_fmt", "yuv420p", "-r", str(FPS),
                "-x264-params", "keyint=60:min-keyint=30", "-color_primaries", "bt709",
                "-color_trc", "bt709", "-colorspace", "bt709"]
        if audio:
            cmd += ["-map", "0:v:0", "-map", "1:a:0", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
                    "-ac", "2"]
        cmd += ["-movflags", "+faststart"]
    else:
        cmd += ["-c:v", "libx264", "-preset", "ultrafast" if draft else "veryfast",
                "-crf", "22" if draft else "15", "-pix_fmt", "yuv420p"]
    if total_frames:
        cmd += ["-frames:v", str(total_frames)]
        if final and audio:
            cmd += ["-t", "%.4f" % (total_frames / FPS)]
    cmd.append(path)
    return subprocess.Popen(cmd, stdin=subprocess.PIPE)


def _norm(w):
    return re.sub(r"[^a-z0-9]", "", w.lower())


def align_path(beat_id):
    base = P("build", "voice", "elevenlabs")
    cur = None
    try:
        cur = open(os.path.join(base, "current.txt")).read().strip()
    except OSError:
        pass
    for d in ([os.path.join(base, cur)] if cur else []) + [base]:
        f = os.path.join(d, beat_id + ".align.final.json")
        if os.path.exists(f):
            return f
    return None


_WT = {}


def word_times(beat, voice):
    """[(start, end)] per narration word, in wav seconds, from the ElevenLabs alignment.
    Unmatched words (pronunciation map) are interpolated. None when unavailable."""
    bid = beat["id"]
    if bid in _WT:
        return _WT[bid]
    res = None
    f = align_path(bid) if voice.get(bid) else None
    if f:
        try:
            al = load_json(f)["alignment"]
            ch, st, en = al["characters"], al["character_start_times_seconds"], al["character_end_times_seconds"]
            sw, cur = [], None
            for c, a0, a1 in zip(ch, st, en):
                if c.isspace():
                    if cur:
                        sw.append(cur)
                    cur = None
                elif cur is None:
                    cur = [c, a0, a1]
                else:
                    cur[0] += c
                    cur[2] = a1
            if cur:
                sw.append(cur)
            nw = (beat.get("narration") or "").split()
            import difflib
            sm = difflib.SequenceMatcher(None, [_norm(w) for w in nw], [_norm(w[0]) for w in sw], autojunk=False)
            m = {}
            for blk in sm.get_matching_blocks():
                for k in range(blk.size):
                    m[blk.a + k] = blk.b + k
            known = sorted(m)
            res = []
            total = sw[-1][2] if sw else 0
            for i in range(len(nw)):
                if i in m:
                    res.append((sw[m[i]][1], sw[m[i]][2]))
                    continue
                prev = max([k for k in known if k < i], default=None)
                nxt = min([k for k in known if k > i], default=None)
                t0 = sw[m[prev]][2] if prev is not None else 0.0
                t1 = sw[m[nxt]][1] if nxt is not None else total
                n0 = prev if prev is not None else -1
                n1 = nxt if nxt is not None else len(nw)
                fr = (i - n0) / float(n1 - n0)
                fr2 = (i + 1 - n0) / float(n1 - n0)
                res.append((t0 + (t1 - t0) * fr - 0.0, t0 + (t1 - t0) * fr2))
            # sanity: monotonic
            if not res or any(res[k][0] + 1e-3 < res[k - 1][0] for k in range(1, len(res))):
                res = None
        except Exception as ex:
            print("  warn: alignment for %s unusable (%s)" % (bid, ex))
            res = None
    _WT[bid] = res
    return res


def display_caption(text):
    """display rule: spoken dollar amounts shown as $N."""
    t = re.sub(r"\b150 of 150\b", "$150 of $150", text)
    t = re.sub(r"\b(\d[\d,]*) dollars?\b", r"$\1", t)
    return t


def caption_schedule(beat, n_frames, voice):
    caps = [c for c in (beat.get("captions") or []) if c and c.strip()]
    if not caps:
        return []
    L = n_frames / FPS
    lead = float(beat.get("_lead", 0.25))
    v = voice.get(beat["id"])
    wt = word_times(beat, voice)
    nw = len((beat.get("narration") or "").split())
    counts = [len(c.split()) for c in caps]
    starts = None
    if wt:
        import difflib
        cw, cid = [], []
        for k, c in enumerate(caps):
            for w in c.split():
                cw.append(_norm(w))
                cid.append(k)
        narr = [_norm(w) for w in (beat.get("narration") or "").split()]
        sm = difflib.SequenceMatcher(None, cw, narr, autojunk=False)
        m = {}
        for blk in sm.get_matching_blocks():
            for j in range(blk.size):
                m[blk.a + j] = blk.b + j
        starts = []
        for k in range(len(caps)):
            idx = [i for i in range(len(cw)) if cid[i] == k]
            hit = next((i for i in idx if i in m), None)
            if hit is None:
                starts = None
                break
            ni = max(0, m[hit] - (hit - idx[0]))
            starts.append(ni)
        if starts and any(starts[k] < starts[k - 1] for k in range(1, len(starts))):
            starts = None
    if starts:
        out = []
        for c, ni in zip(caps, starts):
            out.append([display_caption(c), max(0.0, lead + wt[ni][0] - 0.1), None])
        for k in range(len(out) - 1):
            out[k][2] = out[k + 1][1]
        out[-1][2] = min(L, lead + wt[-1][1] + 0.45)
        return out
    if v:
        t0, t1 = lead, min(L, lead + v["duration"])
    else:
        t0, t1 = 0.15, max(0.5, L - 0.35)
    words = [max(1, n) for n in counts]
    tot = float(sum(words))
    out, t = [], t0
    for c, wc in zip(caps, words):
        d = (t1 - t0) * wc / tot
        out.append([display_caption(c), t, t + d])
        t += d
    out[-1][2] = min(L, t1 + 0.2)
    return out


def paste_alpha(frame, ov, x, y, alpha):
    if alpha <= 0:
        return
    if alpha < 0.999:
        ov = ov.copy()
        a = ov.getchannel("A").point(lambda p: int(p * alpha))
        ov.putalpha(a)
    frame.paste(ov, (int(x), int(y)), ov)


def render_segment(beat, n_frames, tail, e, clip, voice, out_path, draft, log):
    total = n_frames + tail
    clip_path = clip["path"] if clip and os.path.exists(clip["path"]) else None
    times = None
    clip_dur = None
    if clip_path:
        clip_dur = clip.get("duration") or probe_duration(clip_path)
        times = build_timemap(e, clip_dur, total, beat["id"], log, beat.get("kind") == "motion")
    first_in = min([t for t in (times or []) if t is not None] or [0.0])
    dec = Decoder(clip_path, start=max(0.0, first_in - 0.001)) if clip_path else None
    still = None if clip_path else placeholder_frame(beat)
    caps = [(caption_png(c), a, b) for (c, a, b) in caption_schedule(beat, n_frames, voice)]
    badge = badge_png(beat["badge"]) if beat.get("badge") else None
    note = None
    callouts = e.get("callouts", [])
    zpad = max([float(q.get("pad", 0)) for q in e.get("zooms", [])] or [0])
    brolls = broll_for(beat["id"], e)
    L = n_frames / FPS
    for br in brolls:  # at: "start" | "end" | fraction of the beat (<= 1) | seconds (> 1)
        a = br["at"]
        if a == "start":
            a = 0.0
        elif a == "end":
            a = L - br["dur"]
        else:
            a = float(a)
            a = a * L if a <= 1.0 else a
        br["at"] = max(0.0, min(a, L - br["dur"]))
    framed = beat.get("kind") == "capture" and not e.get("fullbleed")
    if framed:
        frame_assets()
    note = note_png(beat["note"], framed) if beat.get("note") else None
    bbadge = badge_png(BROLL_BADGE) if brolls else None
    bdecs = {}
    tmp = out_path + ".part.mp4"
    enc = encoder(tmp, draft)
    fade = 0.18
    last = None
    try:
        for i in range(total):
            u = i / FPS
            if dec:
                buf = dec.get(times[i] if times[i] is not None else None)
                if buf is None:
                    buf = last
                if buf is None:
                    img = placeholder_frame(beat)
                else:
                    img = Image.frombuffer("RGB", (W, H), buf)
                    last = buf
            else:
                img = still
            z, cx, cy = zoom_at(e, u)
            if z > 1.001:
                x0, y0, cw, ch = crop_box(z, cx, cy, zpad)
            else:
                x0, y0, cw, ch = 0, 0, W, H
            if z > 1.001 and y0 + ch > H + 0.5:  # punch-in past the page bottom: paper fill
                img = img.transform((W, H), Image.Transform.EXTENT, (x0, y0, x0 + cw, y0 + ch),
                                    resample=Image.Resampling.BILINEAR, fillcolor=PAPER)
            elif z > 1.001:
                img = img.resize((W, H), Image.Resampling.BICUBIC, box=(x0, y0, x0 + cw, y0 + ch))
            else:
                img = img.copy()
            if callouts:
                d = ImageDraw.Draw(img, "RGBA")
                for co in callouts:
                    a0, a1 = float(co["t0"]), float(co["t1"])
                    if a0 <= u <= a1:
                        al = min(1.0, (u - a0) / 0.25, (a1 - u) / 0.25)
                        bx, by, bw, bh = co["box"]
                        sx, sy = W / cw, H / ch
                        rx0, ry0 = (bx - x0) * sx, (by - y0) * sy
                        rx1, ry1 = (bx + bw - x0) * sx, (by + bh - y0) * sy
                        d.rounded_rectangle([rx0 - 8, ry0 - 8, rx1 + 8, ry1 + 8], radius=14,
                                            outline=GOLD_500 + (int(255 * al),), width=6)
            if framed:
                small = img.resize((FRAME_W, FRAME_H), Image.Resampling.BILINEAR)
                img = FRAME["bg"].copy()
                img.paste(small, (FRAME_X, FRAME_Y), FRAME["mask"])
            in_broll = False
            for br in brolls:
                bu = u - br["at"]
                if 0 <= bu < br["dur"] and i < n_frames:
                    if br["id"] not in bdecs:
                        bdecs[br["id"]] = Decoder(br["path"], start=br["in"], fill=True, look=AI_LOOK)
                    bb = bdecs[br["id"]].get(br["in"] + bu)
                    if bb is not None:
                        bimg = Image.frombuffer("RGB", (W, H), bb)
                        pz = 1.0 + 0.06 * (bu / max(br["dur"], 0.1))  # slow push-in
                        bw_, bh_ = W / pz, H / pz
                        bimg = bimg.resize((W, H), Image.Resampling.BICUBIC,
                                           box=((W - bw_) / 2, (H - bh_) / 2, (W + bw_) / 2, (H + bh_) / 2))
                        k = min(1.0, bu / 0.33, (br["dur"] - bu) / 0.33)
                        img = Image.blend(img, bimg, smooth(k)) if k < 1 else bimg.copy()
                        in_broll = k > 0.5
            if i < n_frames:  # overlays never ride the dissolve tail
                if in_broll and bbadge:
                    paste_alpha(img, bbadge[0], bbadge[1], bbadge[2], 1.0)
                    if badge:
                        paste_alpha(img, badge[0], bbadge[1] + bbadge[0].width + 14, badge[2], 1.0)
                elif badge and not (beat.get("kind") == "motion" and brolls):
                    paste_alpha(img, badge[0], badge[1], badge[2], min(1.0, u / fade))
                if note:
                    paste_alpha(img, note[0], note[1], note[2], min(1.0, u / fade))
                for ci, ((ov, cx_, cy_), a, b) in enumerate(caps):
                    if a <= u < b:
                        al = 1.0
                        if ci == 0:
                            al = min(al, (u - a) / 0.15)
                        if ci == len(caps) - 1:
                            al = min(al, (b - u) / 0.2)
                        paste_alpha(img, ov, cx_, cy_, max(0.0, al))
            enc.stdin.write(img.tobytes())
    finally:
        if dec:
            dec.close()
        for bd in bdecs.values():
            bd.close()
        enc.stdin.close()
        rc = enc.wait()
    if rc != 0:
        raise RuntimeError("encode failed for %s" % beat["id"])
    os.replace(tmp, out_path)


# ---------------------------------------------------------------- visuals mode (story rework)
# beat["visuals"] = [{"source": id, "from": fraction}], pictures in order. Sources:
# c_* capture (full frame, punch-ins via edl), m_* motion scene, anything else = b-roll in
# assets/broll/<id>.mp4 (cover-scaled, slow push-in, AI badge). Per-picture edit decisions:
# edl[beat]["visuals"][<source>] = {parts, zooms, push, pad}.

def stock_path(sid):
    """stock:<id> via assets/stock/manifest.json, or a relative/absolute file path."""
    key = sid[6:] if sid.startswith("stock:") else sid
    if "/" in key or key.endswith((".mp4", ".mov", ".webm")):
        p = key if os.path.isabs(key) else P(key)
        return p if os.path.exists(p) else None
    m = load_json(P("assets", "stock", "manifest.json"), {}) or {}
    items = m.get("clips", m.get("items", m)) if isinstance(m, dict) else m
    if isinstance(items, dict):
        items = [dict(v, id=k) for k, v in items.items() if isinstance(v, dict)]
    for it in items or []:
        if isinstance(it, dict) and it.get("id") == key and it.get("file"):
            f = it["file"]
            for c in (f, P(f), P("assets", "stock", f)):
                if os.path.isabs(c) and os.path.exists(c):
                    return c
    return None


NO_BADGES = (lambda d: d.get("_badges", True) is False)(
    json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "edl.json"))))


def source_kind(sid):
    if sid.startswith("card:"):
        return "text"
    if sid.startswith("stock:") or "/" in sid:
        return "stock"
    if sid.startswith("t_"):
        return "text"
    if sid.startswith("c_"):
        return "capture"
    if sid.startswith("m_"):
        return "motion"
    return "broll"


def source_path(sid, clips):
    k = source_kind(sid)
    if k == "stock":
        return stock_path(sid)
    if k == "text":
        return "text:" + sid if sid in ((load_json(P("edit", "edl.json"), {}) or {}).get("_cards", {})) else None
    if k == "broll":
        p = P("assets", "broll", sid + ".mp4")
        return p if os.path.exists(p) else None
    c = clips.get(sid)
    return c["path"] if c and os.path.exists(c["path"]) else None


def fallback_map():
    fb = {}
    for sh in (load_json(P("script", "broll.json"), {}) or {}).get("shots", []):
        if sh.get("fallback"):
            fb[sh["id"]] = str(sh["fallback"]).split()[0]
    raw = load_json(P("edit", "edl.json"), {}) or {}
    fb.update(raw.get("_fallback", {}))
    return fb


def resolve_source(sid, clips, fb):
    seen = set()
    while not source_path(sid, clips) and sid in fb and sid not in seen:
        seen.add(sid)
        sid = fb[sid]
    return sid


def resolve_at(beat, at, wt=None):
    """seconds into the beat: a number, or {"sent": n} / {"word": n} (narration alignment, 0.12 s early)."""
    if not isinstance(at, dict):
        return float(at)
    lead = float(beat.get("_lead", 0.25))
    words = (beat.get("narration") or "").split()
    if not wt:
        return float(at.get("else", 0))
    if "word" in at:
        i = int(at["word"])
    else:
        sent = [0] + [i for i in range(1, len(words)) if words[i - 1].endswith((".", "!", "?", ":"))]
        i = sent[min(int(at["sent"]), len(sent) - 1)]
    return lead + wt[min(i, len(wt) - 1)][0] - 0.12 + float(at.get("off", 0))


def visual_slots(beat, n_frames, voice=None, clips=None):
    """[(source, start_frame, end_frame, badge)] covering the beat. Cut points come from the
    'from' fractions, snapped to the nearest sentence start (else word start) of the narration
    when alignment exists. Missing b-roll falls back per script/broll.json; adjacent repeats merge."""
    vis = beat.get("visuals") or []
    wt = word_times(beat, voice) if voice else None
    cuts = [0] + [int(round(resolve_at(beat, v["at"], wt) * FPS)) if "at" in v else int(round(float(v.get("from", 0)) * n_frames))
                  for v in vis[1:]]
    if wt:
        lead = float(beat.get("_lead", 0.25))
        words = (beat.get("narration") or "").split()
        sent = [0] + [i for i in range(1, len(words)) if words[i - 1].endswith((".", "!", "?", ":"))]
        for k in range(1, len(cuts)):
            if "at" in vis[k]:
                continue
            t = cuts[k] / FPS
            # earliest sentence start in [t - 0.7, t + 1.8] (pictures land on their sentence)
            cand = [lead + wt[i][0] - 0.12 for i in sent if t - 0.7 <= lead + wt[i][0] - 0.12 <= t + 1.8]
            best = (0.0, min(cand)) if cand else None
            if not best:
                cand = [(abs(lead + wt[i][0] - 0.12 - t), lead + wt[i][0] - 0.12) for i in range(len(words))]
                best = min(cand) if cand and min(cand)[0] < 0.7 else None
            if best:
                cuts[k] = int(round(best[1] * FPS))
        for k in range(1, len(cuts)):  # keep order and at least 1 s per picture
            cuts[k] = max(cuts[k], cuts[k - 1] + FPS)
    fb = fallback_map()
    out = []
    for k, v in enumerate(vis):
        sid = resolve_source(v["source"], clips, fb) if clips is not None else v["source"]
        a = cuts[k]
        e = cuts[k + 1] if k + 1 < len(vis) else n_frames
        badge = v.get("badge")
        if out and out[-1][0] == sid:
            out[-1] = (sid, out[-1][1], max(out[-1][1] + 1, e), out[-1][3] or badge)
        else:
            out.append((sid, a, max(a + 1, e), badge))
    return out


CARD_CACHE = {}


class Track:
    badge = None

    def __init__(self, beat, sid, n_out, clips, ve, log):
        self.sid, self.kind, self.ve = sid, source_kind(sid), ve
        self.ai = self.kind == "broll"  # AI-generated b-roll (badged); real stock footage is not
        if self.kind == "stock":
            self.kind = "broll"
        self.path = source_path(sid, clips)
        self.dec, self.last, self.times = None, None, None
        self.zpad = max([float(q.get("pad", 0)) for q in ve.get("zooms", [])] or [0])
        self.push = float(ve.get("push", 0.045 if self.kind == "broll" else 0.0))
        self.n_out = n_out
        if self.kind == "text" and self.path:
            self.card = (load_json(P("edit", "edl.json"), {}) or {}).get("_cards", {})[sid]
            self.beat, self.wt, self.t0 = beat, ve.get("_wt"), float(ve.get("_t0", 0))
            self.path = None
            self.text_bg = None
            self.dec = None
            self.still = None
            return
        if self.path:
            dur = probe_duration(self.path) or 0
            if self.kind == "capture" and sid in clips and clips[sid].get("duration"):
                dur = float(clips[sid]["duration"])
            e = {"parts": ve["parts"]} if ve.get("parts") else {}
            if not e and self.kind != "capture":
                a_in = float(ve.get("in", 0))
                a_out = min(dur, float(ve.get("out", dur)))
                need = n_out / FPS
                if ve.get("align_end") and a_out - need > a_in:
                    a_in = a_out - need  # end on the shot's best moment
                sp = 1.0
                if self.kind == "broll" and a_out - a_in < need:
                    sp = max(float(ve.get("min_speed", 0.9)), (a_out - a_in) / need)  # gentle slow-mo, no freeze
                    if sp < 0.999:
                        log.append("%s/%s: b-roll %.1fs for %.1fs slot, speed %.2f" % (beat["id"], sid, a_out - a_in, need, sp))
                e = {"parts": [{"in": a_in, "out": a_out, "speed": sp}]}
            self.times = build_timemap(e, dur, n_out, "%s/%s" % (beat["id"], sid), log, self.kind != "capture")
            first = min([t for t in self.times if t is not None] or [0.0])
            self.dec = Decoder(self.path, start=max(0.0, first - 0.001), fill=(self.kind == "broll"),
                               look=((CAMERA_LOOK if ve.get("no_warm") else AI_LOOK) if self.ai else STOCK_LOOK + (
                                   ",colorbalance=rs=0.03:gs=0.005:bs=-0.04:rm=0.03:bm=-0.03" if ve.get("warm") else ""))
                               if self.kind == "broll" else None)
        else:
            self.still = placeholder_frame({"id": beat["id"], "source": sid, "kind": self.kind})

    def text_frame(self, j):
        """designed text card: paper, serif, forest ink, gold rule; lines fade and rise in."""
        u = j / FPS
        if self.text_bg is None:
            bg = Image.new("RGB", (W, H), PAPER)
            vg = Image.new("L", (W, H), 0)
            ImageDraw.Draw(vg).ellipse([-300, -260, W + 300, H + 260], fill=255)
            from PIL import ImageFilter
            vg = vg.filter(ImageFilter.GaussianBlur(160))
            dark = Image.new("RGB", (W, H), (226, 229, 214))
            bg = Image.composite(bg, dark, vg)
            self.text_bg = bg
            self.fonts = {}
        img = self.text_bg.copy()
        d = ImageDraw.Draw(img, "RGBA")
        for ln in self.card["lines"]:
            a0 = resolve_at(self.beat, ln.get("at", 0), self.wt) - self.t0
            k = smooth((u - a0) / 0.7)
            if k <= 0:
                continue
            size = int(ln.get("size", 72))
            key = (ln.get("style", "serif"), size)
            if key not in self.fonts:
                if key[0] == "serif":
                    try:
                        self.fonts[key] = ImageFont.truetype("/System/Library/Fonts/Supplemental/Iowan Old Style.ttc", size, index=int(ln.get("index", 0)))
                    except Exception:
                        self.fonts[key] = serif(size)
                else:
                    self.fonts[key] = font(size, ln.get("weight", "Medium"))
            f = self.fonts[key]
            col = tuple(ln.get("color", FOREST_900))
            y = float(ln["y"]) + (1 - k) * 14
            if ln.get("rule"):
                wv = float(ln["rule"]) * k
                d.rectangle([W / 2 - wv / 2, y, W / 2 + wv / 2, y + 3], fill=GOLD_500 + (int(255 * k),))
                continue
            tw = d.textlength(ln["text"], font=f)
            d.text(((W - tw) / 2, y), ln["text"], font=f, fill=col + (int(255 * k),))
        return img

    def frame(self, j):
        """image for local output frame j."""
        if self.kind == "text" and getattr(self, "card", None) is not None:
            return self.text_frame(j)
        if not self.dec:
            return self.still
        j = min(j, self.n_out - 1)
        buf = self.dec.get(self.times[j] if self.times[j] is not None else None)
        if buf is None:
            buf = self.last
        if buf is None:
            return placeholder_frame({"id": "?", "source": self.sid, "kind": self.kind})
        self.last = buf
        img = Image.frombuffer("RGB", (W, H), buf)
        u = j / FPS
        if self.ve.get("card"):
            return self.card_frame(img, u, j)
        z, cx, cy = zoom_at(self.ve, u)
        anchor = self.ve.get("anchor")
        if self.kind == "broll" and anchor and z <= 1.001:
            z = float(self.ve.get("base_z", 1.0)) * (1.0 + self.push * (j / max(1, self.n_out - 1)))
            cw, ch = W / z, H / z
            x0, y0 = float(anchor[0]) * (W - cw), float(anchor[1]) * (H - ch)
            return img.resize((W, H), Image.Resampling.BICUBIC, box=(x0, y0, x0 + cw, y0 + ch))
        if self.push > 0:
            z = z * float(self.ve.get("base_z", 1.0)) * (1.0 + self.push * (j / max(1, self.n_out - 1)))
        if z > 1.001:
            x0, y0, cw, ch = crop_box(z, cx, cy, self.zpad)
            if y0 + ch > H + 0.5:
                return img.transform((W, H), Image.Transform.EXTENT, (x0, y0, x0 + cw, y0 + ch),
                                     resample=Image.Resampling.BILINEAR, fillcolor=PAPER)
            return img.resize((W, H), Image.Resampling.BICUBIC, box=(x0, y0, x0 + cw, y0 + ch))
        return img.copy()

    def card_box(self, u):
        c = self.ve["card"]
        kf = c if isinstance(c, list) else [{"t": 0, "box": c["box"] if isinstance(c, dict) else c}]
        if u <= kf[0]["t"]:
            return kf[0]["box"]
        for a, b in zip(kf, kf[1:]):
            if a["t"] <= u <= b["t"]:
                k = smooth((u - a["t"]) / max(0.01, b["t"] - a["t"]))
                return [a["box"][q] + (b["box"][q] - a["box"][q]) * k for q in range(4)]
        return kf[-1]["box"]

    def card_frame(self, img, u, j):
        """the moment that matters, cropped and held up centered like a phone screen."""
        bx, by, bw, bh = self.card_box(u)
        top, maxh, maxw = 96, 756, 1700
        c = self.ve["card"]
        if isinstance(c, dict) and c.get("width"):
            maxw = float(c["width"]) * W
        sc = min(maxh / float(bh), maxw / float(bw))
        dw, dh = int(round(bw * sc)), int(round(bh * sc))
        pz = 1.0 + float(self.ve.get("push", 0.025)) * (j / max(1, self.n_out - 1))
        cw, ch = bw / pz, bh / pz
        x0, y0 = bx + (bw - cw) / 2, by + (bh - ch) / 2
        x0, y0 = min(max(x0, 0), W - cw), min(max(y0, 0), H - ch)
        crop = img.resize((dw, dh), Image.Resampling.BICUBIC, box=(x0, y0, x0 + cw, y0 + ch))
        key = (dw, dh)
        if key not in CARD_CACHE:
            bg = Image.new("RGB", (W, H), FOREST_900)
            d = ImageDraw.Draw(bg)
            for yy in range(H):
                a = yy / H
                d.line([(0, yy), (W, yy)], fill=tuple(int(FOREST_900[q] * (1 - a * 0.35) + FOREST_700[q] * a * 0.35) for q in range(3)))
            px, py = (W - dw) // 2, top + (maxh - dh) // 2
            from PIL import ImageFilter
            sh = Image.new("L", (W, H), 0)
            ImageDraw.Draw(sh).rounded_rectangle([px - 6, py + 10, px + dw + 6, py + dh + 22], radius=26, fill=120)
            sh = sh.filter(ImageFilter.GaussianBlur(20))
            bg.paste(Image.new("RGB", (W, H), (4, 14, 8)), (0, 0), sh)
            m = Image.new("L", (dw, dh), 0)
            ImageDraw.Draw(m).rounded_rectangle([0, 0, dw - 1, dh - 1], radius=22, fill=255)
            CARD_CACHE[key] = (bg, m, px, py)
        bg, m, px, py = CARD_CACHE[key]
        out = bg.copy()
        out.paste(crop, (px, py), m)
        return out

    def close(self):
        if self.dec:
            self.dec.close()


def render_segment_visuals(beat, n_frames, tail, e, clips, voice, out_path, draft, log):
    total = n_frames + tail
    D = DISSOLVE_FRAMES
    slots = visual_slots(beat, n_frames, voice, clips)
    vedl = e.get("visuals", {})
    tracks = []
    used = {}
    for k, (sid, a, b, vb) in enumerate(slots):
        end = (b + D) if k + 1 < len(slots) else total  # outgoing picture runs under the dissolve
        ve = dict(vedl.get(sid, {}))
        if source_kind(sid) == "motion" and a > 0 and not ve.get("parts") and ve.get("sync", True):
            ve["in"] = a / FPS  # motion scenes run on the beat clock: enter mid-scene in sync
        if sid in used and source_kind(sid) in ("broll", "stock") and not ve.get("parts"):
            ve["in"] = used[sid]
            ve.pop("align_end", None)
        used[sid] = float(ve.get("in", 0)) + (end - a) / FPS
        ve["_wt"] = word_times(beat, voice) if voice else None
        ve["_t0"] = a / FPS
        tr = Track(beat, sid, end - a, clips, ve, log)
        tr.badge = badge_png(vb) if vb else None
        tracks.append((tr, a, end))
    caps = [(caption_png(c), a, b) for (c, a, b) in caption_schedule(beat, n_frames, voice)]
    badge = badge_png(beat["badge"]) if beat.get("badge") else None
    bbadge = badge_png(BROLL_BADGE)
    note = note_top_png(beat["note"], plate=True) if beat.get("note") else None
    if note:  # edl note_pos: tr (top right, default) | tr2 (top right, below the app header) | tl2 (top left, under the badges)
        pos = e.get("note_pos", "tr")
        if pos == "tr2":
            note = (note[0], note[1], 170)
        elif pos == "tl2":
            note = (note[0], 40, 92)
        elif pos == "bc":  # centered, between a held-up card (ends y 852) and the caption plate
            note = (note[0], (W - note[0].width) // 2, 860)
    tmp = out_path + ".part.mp4"
    enc = encoder(tmp, draft)
    try:
        for i in range(total):
            u = i / FPS
            act = [(t, a, b) for (t, a, b) in tracks if a <= i < b]
            if len(act) >= 2:
                (t1, a1, _), (t2, a2, _) = act[-2], act[-1]
                w = smooth((i - a2 + 1) / float(D + 1))
                im1 = np.asarray(t1.frame(i - a1), dtype=np.float32)
                im2 = np.asarray(t2.frame(i - a2), dtype=np.float32)
                img = Image.fromarray((im1 * (1 - w) + im2 * w).astype(np.uint8))
                dom = t2 if w >= 0.5 else t1
                broll_on = t1.ai or t2.ai
            else:
                t, a, _ = act[-1]
                img = t.frame(i - a)
                dom = t
                broll_on = t.ai
            if (i < D and e.get("_prev_broll")) or (i >= n_frames and e.get("_next_broll")):
                broll_on = True  # matching badge on both sides of a beat-to-beat dissolve
            if e.get("title"):
                img = title_overlay(img, e["title"], u)
            if NO_BADGES:
                broll_on = False
            if True:
                x = 40
                if broll_on:
                    paste_alpha(img, bbadge[0], x, bbadge[2], 1.0)
                    x += bbadge[0].width + 14
                bd = dom.badge or (badge if dom.kind != "motion" else None)  # motion scenes carry their own labels
                if bd and not NO_BADGES:
                    paste_alpha(img, bd[0], x, bd[2], 1.0)
                if note and dom.kind == "capture" and i < n_frames:
                    paste_alpha(img, note[0], note[1], note[2], 1.0)
                for ci, ((ov, cx_, cy_), a, b) in enumerate(caps if i < n_frames else []):
                    if a <= u < b:
                        al = 1.0
                        if ci == 0:
                            al = min(al, (u - a) / 0.15)
                        if ci == len(caps) - 1:
                            al = min(al, (b - u) / 0.2)
                        paste_alpha(img, ov, cx_, cy_, max(0.0, al))
            enc.stdin.write(img.tobytes())
    finally:
        for t, _, _ in tracks:
            t.close()
        enc.stdin.close()
        rc = enc.wait()
    if rc != 0:
        raise RuntimeError("encode failed for %s" % beat["id"])
    os.replace(tmp, out_path)


# ---------------------------------------------------------------- audio

def run(cmd, **kw):
    r = subprocess.run(cmd, capture_output=True, text=True, **kw)
    if r.returncode != 0:
        sys.stderr.write(r.stderr[-2000:])
        raise RuntimeError("command failed: %s" % " ".join(cmd[:6]))
    return r


def make_bed(total_sec, path):
    want = ((load_json(P("edit", "edl.json"), {}) or {}).get("_audio", {}) or {}).get("bed")
    ext = (want if os.path.isabs(want) else P(want)) if want else P("assets", "music", "bed-warm.wav")
    if want and not os.path.exists(ext):
        print("  WARNING: _audio.bed %s not found" % want)
    if os.path.exists(ext) and os.path.getsize(ext) > 1000:
        run(["ffmpeg", "-v", "error", "-y", "-stream_loop", "-1", "-i", ext, "-af",
             "aresample=48000,apad,atrim=0:%.3f,afade=t=out:st=%.2f:d=3.0" % (total_sec, max(0, total_sec - 3.0)),
             "-ar", "48000", "-ac", "2", "-t", "%.3f" % total_sec, path])
        print("  bed: %s" % os.path.relpath(ext, P()))
        return True
    _synth_bed(total_sec, path)
    print("  bed: synthesized pad, pulled down 8 dB (bed-warm.wav not found)")
    return False


def _synth_bed(total_sec, path):
    """warm synthesized pad: two chords crossfading every 8 s, soft sub, slow detune, lowpassed."""
    dur = total_sec + 1
    # A add9 (A1 sub, A2 E3 B3 C#4) <-> F#m7 colour (F#1 sub, F#2 C#3 A3 E4)
    def chord(r, f, d):
        return ("(0.55*sin(2*PI*%s*t)+sin(2*PI*%s*t)+sin(2*PI*%s*t)+0.7*sin(2*PI*%s*t)"
                "+0.5*sin(2*PI*%s*t)+0.42*sin(2*PI*%s*t)+0.12*sin(4*PI*%s*t))") % (
            r[0], r[1], r[1] + d, r[2], r[3], r[4] + d * 0.5, r[1])
    A = (55.0, 110.0, 164.81, 246.94, 277.18)
    Fs = (46.25, 92.5, 138.59, 220.0, 329.63)
    mixw = "(0.5+0.5*cos(2*PI*t/16))"
    L = "0.07*(%s*%s+%s*(1-%s))" % (chord(A, 0, 0.35), mixw, chord(Fs, 0, 0.3), mixw)
    R = "0.07*(%s*%s+%s*(1-%s))" % (chord(A, 0, -0.3), mixw, chord(Fs, 0, -0.4), mixw)
    run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi",
         "-i", "aevalsrc='%s|%s':s=48000:d=%.2f" % (L, R, dur),
         "-af", "lowpass=f=950,lowpass=f=1500,tremolo=f=0.11:d=0.2,"
                "aecho=0.8:0.55:140|210:0.28|0.2,"
                "afade=t=in:d=1.5,afade=t=out:st=%.2f:d=2.0" % max(0, total_sec - 2.0),
         "-ar", "48000", "-ac", "2", "-t", "%.3f" % total_sec, path])


def swell_expr(tl, swells):
    """volume expression for the bed: raised-cosine swells, gain in dB."""
    terms = []
    starts = {t["beat"]["id"]: t["start"] / FPS for t in tl}
    lens = {t["beat"]["id"]: t["frames"] / FPS for t in tl}
    for sw in swells or []:
        if sw.get("beat") not in starts:
            continue
        a = starts[sw["beat"]] + (float(sw.get("at", 0)) * lens[sw["beat"]] if float(sw.get("at", 0)) <= 1 else float(sw["at"]))
        d = float(sw.get("dur", 5))
        g = 10 ** (float(sw.get("db", 3)) / 20) - 1
        terms.append("%.4f*between(t,%.3f,%.3f)*0.5*(1-cos(2*PI*(t-%.3f)/%.3f))" % (g, a, a + d, a, d))
    return "1+" + "+".join(terms) if terms else None


TITLE_CACHE = {}


def title_overlay(img, spec, u):
    """large serif title lower-left over a soft dark gradient; lines fade/rise in at their `at` (s)."""
    if "grad" not in TITLE_CACHE:
        g = np.zeros((H, W), dtype=np.float32)
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        g = np.clip((yy - H * 0.35) / (H * 0.65), 0, 1) ** 1.3 * 0.62 + np.clip(1 - xx / (W * 0.75), 0, 1) * 0.22
        TITLE_CACHE["grad"] = Image.fromarray((np.clip(g, 0, 0.75) * 255).astype(np.uint8))
    k0 = smooth(u / 0.5)
    img = img.convert("RGB")
    dark = Image.new("RGB", (W, H), (8, 22, 14))
    mask = TITLE_CACHE["grad"].point(lambda v: int(v * k0))
    img = Image.composite(dark, img, mask)
    d = ImageDraw.Draw(img, "RGBA")
    for ln in spec["lines"]:
        k = smooth((u - float(ln.get("at", 0))) / 0.6)
        if k <= 0:
            continue
        key = ("t", int(ln["size"]), int(ln.get("index", 0)))
        if key not in TITLE_CACHE:
            try:
                TITLE_CACHE[key] = ImageFont.truetype("/System/Library/Fonts/Supplemental/Iowan Old Style.ttc", key[1], index=key[2])
            except Exception:
                TITLE_CACHE[key] = serif(key[1])
        col = tuple(ln.get("color", (246, 241, 228)))
        y = float(ln["y"]) + (1 - k) * 16
        d.text((float(ln.get("x", 120)) + 2, y + 3), ln["text"], font=TITLE_CACHE[key], fill=(0, 0, 0, int(110 * k)))
        d.text((float(ln.get("x", 120)), y), ln["text"], font=TITLE_CACHE[key], fill=col + (int(255 * k),))
    return img


def gate_expr(tl, windows, fade=1.5):
    """volume expression that plays the bed only inside windows [{from: [beat, s], to: [beat, s|"end"]}]."""
    starts = {t["beat"]["id"]: t["start"] / FPS for t in tl}
    lens = {t["beat"]["id"]: t["frames"] / FPS for t in tl}

    def at(ref):
        b, off = ref
        if b not in starts:
            return None
        return starts[b] + (lens[b] if off == "end" else float(off))
    terms = []
    for w in windows or []:
        a, b = at(w["from"]), at(w["to"])
        if a is None or b is None:
            continue
        fi = 0.0 if a <= 0.01 else fade
        fo = float(w.get("fade_out", fade))
        up = "1" if fi == 0 else "st(0,clip((t-%.3f)/%.3f,0,1))*ld(0)*(3-2*ld(0))" % (a, fi)
        dn = "st(1,clip((%.3f-t)/%.3f,0,1))*ld(1)*(3-2*ld(1))" % (b, fo)
        terms.append("between(t,%.3f,%.3f)*%s*%s" % (a, b, up, dn))
    return "+".join(terms) if terms else None


def build_audio(tl, voice, total_frames, scratch, swells=None, bed_db=0.0):
    total = total_frames / FPS
    bed = os.path.join(scratch, "bed.wav")
    ext_bed = make_bed(total, bed)
    if not ext_bed:
        bed_db -= 8.0
    vo = [(t["start"] / FPS + float(t["beat"].get("_lead", 0.25)), voice[t["beat"]["id"]]["path"]) for t in tl if t["beat"]["id"] in voice]
    mix = os.path.join(scratch, "mix_pre.wav")
    if not vo:
        # bed alone, normalized low
        run(["ffmpeg", "-v", "error", "-y", "-i", bed, "-af",
             "loudnorm=I=%.1f:TP=-3:LRA=7,aresample=48000" % BED_ONLY_LUFS,
             "-ar", "48000", "-ac", "2", "-t", "%.3f" % total, mix])
        return mix, False
    cmd = ["ffmpeg", "-v", "error", "-y", "-i", bed]
    for _, p in vo:
        cmd += ["-i", p]
    fc = []
    for k, (st, _) in enumerate(vo, 1):
        ms = int(round(st * 1000))
        fc.append("[%d:a]aresample=48000,aformat=channel_layouts=stereo,afade=t=in:d=0.01,areverse,afade=t=in:d=0.03,areverse,adelay=%d|%d[v%d]" % (k, ms, ms, k))
    fc.append("".join("[v%d]" % k for k in range(1, len(vo) + 1)) +
              "amix=inputs=%d:normalize=0:duration=longest,highpass=f=70,"
              "acompressor=threshold=-20dB:ratio=2.5:attack=8:release=180:makeup=2,"
              "apad=whole_dur=%.3f,asplit=2[vo][sc]" % (len(vo), total))
    # bed level: about 8 dB under narration in the gaps, ducked to about 12 dB under while speaking
    sx = swell_expr(tl, swells)
    gx = gate_expr(tl, ((load_json(P("edit", "edl.json"), {}) or {}).get("_audio", {}) or {}).get("bed_on"))
    fc.append("[0:a]aresample=48000,volume=%.3f%s%s[bed0]" % (
        10 ** (bed_db / 20), (",volume='%s':eval=frame" % sx) if sx else "",
        (",volume='%s':eval=frame" % gx) if gx else ""))
    duck = float(((load_json(P("edit", "edl.json"), {}) or {}).get("_audio", {}) or {}).get("duck_ratio", 2.2))
    fc.append("[bed0][sc]sidechaincompress=threshold=0.03:ratio=%.2f:attack=60:release=700[bedd]" % duck)
    fc.append("[vo][bedd]amix=inputs=2:normalize=0:duration=first[m]")
    cmd += ["-filter_complex", ";".join(fc), "-map", "[m]", "-ar", "48000", "-t", "%.3f" % total, mix]
    run(cmd)
    # two-pass loudnorm to -14 LUFS, TP -1
    r = run(["ffmpeg", "-hide_banner", "-i", mix, "-af",
             "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"])
    txt = r.stderr
    js = json.loads(txt[txt.rfind("{"):txt.rfind("}") + 1])
    out = os.path.join(scratch, "mix.wav")
    run(["ffmpeg", "-v", "error", "-y", "-i", mix, "-af",
         "loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=%s:measured_TP=%s:measured_LRA=%s:"
         "measured_thresh=%s:offset=%s:linear=true,aresample=48000,alimiter=limit=0.66:attack=2:release=60:level=false" % (
             js["input_i"], js["input_tp"], js["input_lra"], js["input_thresh"], js["target_offset"]),
         "-ar", "48000", "-ac", "2", "-t", "%.3f" % total, out])
    return out, True


# ---------------------------------------------------------------- main

def seg_hash(beat, n, tail, e, clip, voice, draft):
    h = hashlib.sha256()
    h.update(VERSION.encode())
    h.update(json.dumps(beat, sort_keys=True).encode())
    h.update(json.dumps(e, sort_keys=True).encode())
    h.update(json.dumps(broll_for(beat["id"], e), sort_keys=True).encode())
    h.update(("%d|%d|%s" % (n, tail, draft)).encode())
    if beat.get("kind") == "capture" and not e.get("fullbleed"):
        h.update(("framed|%d|%d|%d" % (FRAME_W, FRAME_H, FRAME_Y)).encode())
    v = voice.get(beat["id"])
    h.update(json.dumps(v, sort_keys=True).encode() if v else b"-")
    if clip and "visuals" in clip:
        h.update(json.dumps(clip["visuals"], sort_keys=True).encode())
    elif clip and os.path.exists(clip["path"]):
        st = os.stat(clip["path"])
        h.update(("%s|%d|%d" % (clip["path"], st.st_size, int(st.st_mtime))).encode())
    else:
        h.update(b"placeholder")
    return h.hexdigest()[:16]


def cmd_durations():
    beats, fallback = load_beats()
    voice = voice_index()
    edl = load_json(P("edit", "edl.json"), {}) or {}
    tl = timeline(beats, voice, edl)
    out = {}
    for k, t in enumerate(tl):
        b = t["beat"]
        if b.get("visuals"):
            slots = visual_slots(b, t["frames"], voice, clip_index())
            for j, (sid, a, e_, _vb) in enumerate(slots):
                if source_kind(sid) != "motion":
                    continue
                last = j + 1 == len(slots)
                n = e_ + (DISSOLVE_FRAMES if (not last or k + 1 < len(tl)) else 0)  # scene clock = beat clock
                out[sid] = max(out.get(sid, 0), round(n / FPS, 3))
        elif b.get("source"):
            out[b["source"]] = round(t["frames"] / FPS, 3)
    os.makedirs(P("build"), exist_ok=True)
    with open(P("build", "durations.json"), "w") as f:
        json.dump(out, f, indent=1)
    total = sum(t["frames"] for t in tl) / FPS
    print("durations.json: %d sources, total %.1fs (%d:%04.1f)%s" % (
        len(out), total, total // 60, total % 60, "  [beats.json missing: fallback order]" if fallback else ""))
    return out


def sections_change(tl, k):
    return k + 1 < len(tl) and tl[k + 1]["beat"].get("section") != tl[k]["beat"].get("section")


def _render_job(job):
    b, n, tail, e, clip, voice, out, draft, hsh = job
    t0 = time.time()
    log = []
    if b.get("visuals"):
        render_segment_visuals(b, n, tail, e, clip["clips"], voice, out, draft, log)
    else:
        render_segment(b, n, tail, e, clip, voice, out, draft, log)
    with open(out + ".hash", "w") as f:
        f.write(hsh)
    return ("  seg %s %s %.1fs (+%df) rendered in %.0fs" % (
        b["id"], b.get("source"), n / FPS, tail, time.time() - t0), log)


def cmd_all(only=None, draft=False):
    t_start = time.time()
    beats, fallback = load_beats()
    voice = voice_index()
    clips = clip_index()
    edl = load_json(P("edit", "edl.json"), {}) or {}
    edl = {k: v for k, v in edl.items() if not k.startswith("_")}
    tl = timeline(beats, voice, edl)
    segdir = P("build", "seg")
    os.makedirs(segdir, exist_ok=True)
    log, placeholders, jobs = [], [], []
    for k, t in enumerate(tl):
        b = t["beat"]
        tail = DISSOLVE_FRAMES if (sections_change(tl, k) or (b.get("visuals") and k + 1 < len(tl))) else 0
        t["tail"] = tail
        if b.get("visuals"):
            sigs = {}
            fbm = fallback_map()
            for v in b["visuals"]:
                rs = resolve_source(v["source"], clips, fbm)
                if rs != v["source"]:
                    log.append("%s: %s missing, fallback %s" % (b["id"], v["source"], rs))
                sp = source_path(rs, clips)
                if sp and sp.startswith("text:"):
                    sigs[v["source"]] = hashlib.sha256(json.dumps(
                        (load_json(P("edit", "edl.json"), {}) or {}).get("_cards", {}).get(rs), sort_keys=True).encode()).hexdigest()[:12]
                    continue
                if not sp:
                    placeholders.append("%s (%s)" % (b["id"], v["source"]))
                    sigs[v["source"]] = "missing"
                else:
                    st = os.stat(sp)
                    sigs[v["source"]] = "%d|%d" % (st.st_size, int(st.st_mtime))
                    k_ = source_kind(rs)
                    if k_ in ("broll", "stock"):
                        sigs[v["source"]] += "|" + (AI_LOOK if k_ == "broll" else STOCK_LOOK)
            clip = {"visuals": sigs, "clips": clips}
        else:
            clip = clips.get(b.get("source"))
            if not clip or not os.path.exists(clip["path"]):
                placeholders.append("%s (%s)" % (b["id"], b.get("source")))
        if only and b["id"] != only:
            continue
        e = dict(edl.get(b["id"], {}))
        if b.get("visuals"):
            def _kind_at(bb, first):
                v = bb.get("visuals") or [{"source": bb.get("source", "")}]
                return source_kind(resolve_source((v[0] if first else v[-1])["source"], clips, fallback_map()))
            e["_prev_broll"] = k > 0 and _kind_at(tl[k - 1]["beat"], False) == "broll"
            e["_next_broll"] = k + 1 < len(tl) and _kind_at(tl[k + 1]["beat"], True) == "broll"
        hsh = seg_hash(b, t["frames"], tail, e, clip, voice, draft)
        out = os.path.join(segdir, b["id"] + ".mp4")
        hf = out + ".hash"
        if os.path.exists(out) and os.path.exists(hf) and open(hf).read().strip() == hsh:
            continue
        jobs.append((b, t["frames"], tail, e, clip, voice, out, draft, hsh))
    workers = int(os.environ.get("EDIT_WORKERS", "1"))
    if workers <= 1:  # in-process: no orphan workers if the build is killed
        for job in jobs:
            res = _render_job(job)
            print(res[0], flush=True)
            log.extend(res[1])
    else:
        with ProcessPoolExecutor(max_workers=workers) as ex:
            for res in ex.map(_render_job, jobs):
                print(res[0], flush=True)
                log.extend(res[1])
    for line in log:
        print("  note:", line)
    if only:
        return
    # assemble
    total_frames = sum(t["frames"] for t in tl)
    scratch = P("build", "seg", "_audio")
    os.makedirs(scratch, exist_ok=True)
    raw = load_json(P("edit", "edl.json"), {}) or {}
    au = raw.get("_audio", {})
    audio, has_vo = build_audio(tl, voice, total_frames, scratch, au.get("swells"), float(au.get("bed_db", 0)))
    os.makedirs(P("out"), exist_ok=True)
    final = P("out", "backed-demo.mp4")
    tmp = final + ".part.mp4"
    enc = encoder(tmp, draft, final=True, audio=audio, total_frames=total_frames)
    carry = None  # list of tail frames (np arrays) from previous seg
    written = 0
    try:
        for t in tl:
            path = os.path.join(segdir, t["beat"]["id"] + ".mp4")
            dec = Decoder(path)
            n, tail = t["frames"], t["tail"]
            for i in range(n + tail):
                buf = dec.get(i / FPS)
                if buf is None:
                    buf = bytes(FRAME_BYTES)
                if i >= n:
                    carry.append(np.frombuffer(buf, np.uint8))
                    continue
                if carry is not None and i < len(carry):
                    a = smooth((i + 1) / (len(carry) + 1))
                    cur = np.frombuffer(buf, np.uint8).astype(np.float32)
                    mixed = carry[i].astype(np.float32) * (1 - a) + cur * a
                    enc.stdin.write(mixed.astype(np.uint8).tobytes())
                else:
                    enc.stdin.write(buf)
                written += 1
                if i == n - 1 and tail:
                    carry = []
            dec.close()
            if not tail:
                carry = None
            elif carry is not None and len(carry) == 0:
                carry = None
    finally:
        enc.stdin.close()
        rc = enc.wait()
    if rc != 0:
        raise RuntimeError("final encode failed")
    os.replace(tmp, final)
    shutil.rmtree(scratch, ignore_errors=True)
    total = total_frames / FPS
    print("\nplaceholders used: %s" % (", ".join(placeholders) if placeholders else "none"))
    print("narration: %s (%d/%d beats)" % ("in" if has_vo else "none, bed only", len(voice), len(tl)))
    if fallback:
        print("WARNING: script/beats.json missing, fallback beat order used")
    print("timeline: %d frames = %.2fs (%d:%05.2f)%s" % (
        total_frames, total, total // 60, total % 60,
        "" if 170 <= total <= 190 else "  [outside 2:50-3:10 target]"))
    verify(final, total_frames)
    print("built in %.0fs" % (time.time() - t_start))


def cmd_remux():
    """re-mix the audio only and mux it onto the current out/backed-demo.mp4 (video stream copied)."""
    beats, _ = load_beats()
    voice = voice_index()
    raw = load_json(P("edit", "edl.json"), {}) or {}
    edl = {k: v for k, v in raw.items() if not k.startswith("_")}
    tl = timeline(beats, voice, edl)
    total_frames = sum(t["frames"] for t in tl)
    scratch = P("build", "seg", "_audio")
    os.makedirs(scratch, exist_ok=True)
    au = raw.get("_audio", {})
    audio, _ = build_audio(tl, voice, total_frames, scratch, au.get("swells"), float(au.get("bed_db", 0)))
    final = P("out", "backed-demo.mp4")
    tmp = final + ".remux.mp4"
    run(["ffmpeg", "-v", "error", "-y", "-i", final, "-i", audio, "-map", "0:v:0", "-map", "1:a:0",
         "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
         "-t", "%.4f" % (total_frames / FPS), "-movflags", "+faststart", tmp])
    os.replace(tmp, final)
    shutil.rmtree(scratch, ignore_errors=True)
    verify(final, total_frames)


def verify(path, expect_frames=None):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                        "stream=codec_type,codec_name,profile,width,height,r_frame_rate,sample_rate,channels,nb_frames,duration:format=duration,size",
                        "-of", "json", path], capture_output=True, text=True)
    j = json.loads(r.stdout)
    fmt = j["format"]
    print("ffprobe: duration %.3fs, size %.1f MB" % (float(fmt["duration"]), int(fmt["size"]) / 1e6))
    for s in j["streams"]:
        if s["codec_type"] == "video":
            print("  video: %s %s %dx%d %s fps, %s frames%s" % (
                s["codec_name"], s.get("profile"), s["width"], s["height"], s["r_frame_rate"],
                s.get("nb_frames"),
                "" if not expect_frames or str(expect_frames) == s.get("nb_frames") else
                "  [expected %d]" % expect_frames))
        else:
            print("  audio: %s %s Hz %s ch, %.3fs" % (s["codec_name"], s["sample_rate"], s["channels"],
                                                     float(s.get("duration", 0))))
    m = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-af", "ebur128=peak=true",
                        "-f", "null", "-"], capture_output=True, text=True).stderr
    tail = m[m.rfind("Summary:"):]
    vals = [l.strip() for l in tail.splitlines() if l.strip().startswith(("I:", "Peak:", "LRA:"))]
    print("  loudness:", " | ".join(vals))


def main():
    global ROOT
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["durations", "all", "verify", "remux"])
    ap.add_argument("--only")
    ap.add_argument("--draft", action="store_true")
    ap.add_argument("--root")
    a = ap.parse_args()
    if a.root:
        ROOT = os.path.abspath(a.root)
    if a.cmd == "durations":
        cmd_durations()
    elif a.cmd == "verify":
        verify(P("out", "backed-demo.mp4"))
    elif a.cmd == "remux":
        cmd_remux()
    else:
        cmd_durations()
        cmd_all(a.only, a.draft)


if __name__ == "__main__":
    main()
