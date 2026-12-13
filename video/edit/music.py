#!/usr/bin/env python3
"""Warm, peppy music bed (C major, 100 bpm, only I/IV/V triads) synthesized with numpy only.

Run from the video folder:  python3 edit/music.py
Writes assets/music/bed-warm.wav (48 kHz, stereo, 16-bit, 170 s, ~-20 LUFS).
Layers: felt-piano arpeggio (left), Karplus-Strong guitar picking (right, from bar 9),
no pad, no lift: constant level (the editor does all level moves). Seeded, so re-runs are identical.
"""
import os, re, subprocess, wave
import numpy as np

SR = 48000
DUR = 170.0
BPM = 100.0
BEAT = 60.0 / BPM
BAR = 4 * BEAT
FADE_IN, FADE_OUT = 1.5, 4.0
TARGET_LUFS = -20.0
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "assets", "music", "bed-warm.wav")
rng = np.random.default_rng(20261213)
N = int(SR * DUR)


def midi_hz(m):
    return 440.0 * 2 ** ((m - 69) / 12.0)


# Chords as MIDI note lists: plain major triads I, IV, V only (no minor chords)
C, G, F = [60, 64, 67], [55, 59, 62], [53, 57, 60]
# Phrase A: I | V | IV | I   Phrase B: I | IV | I | V
PHRASE_A = [(C, 4), (G, 4), (F, 4), (C, 4)]
PHRASE_B = [(C, 4), (F, 4), (C, 4), (G, 4)]

timeline = []  # (start_sec, dur_sec, chord)
t, k = 0.0, 0
while t < DUR:
    for ch, beats in (PHRASE_A if k % 2 == 0 else PHRASE_B):
        timeline.append((t, beats * BEAT, ch))
        t += beats * BEAT
    k += 1
# Force the final chord region (last ~2 bars) to tonic C for a resolved ending
end_t = DUR - 2 * BAR
timeline = [(s, d, ch) for (s, d, ch) in timeline if s < end_t] + [(end_t, 2 * BAR + 1, C)]


def chord_at(sec):
    for s, d, ch in timeline:
        if s <= sec < s + d:
            return ch
    return C


# ---------- piano ----------
_piano_cache = {}

def piano_note(m, length=1.4):
    key = m
    if key not in _piano_cache:
        n = int(SR * length)
        tt = np.arange(n) / SR
        f0 = midi_hz(m)
        sig = np.zeros(n)
        amps = [1.0, 0.45, 0.22, 0.10, 0.05, 0.025]
        for h, a in enumerate(amps, start=1):
            fh = f0 * h * (1 + 0.0004 * h * h)  # slight inharmonicity
            if fh > 9000:
                break
            dec = 0.55 / (1 + 0.35 * (h - 1))  # upper partials die faster (felt)
            sig += a * np.sin(2 * np.pi * fh * tt) * np.exp(-tt / dec)
        att = np.minimum(1.0, tt / 0.005)
        rel = np.clip((length - tt) / 0.2, 0, 1)
        _piano_cache[key] = sig * att * rel / sum(amps)
    return _piano_cache[key]


# ---------- guitar (Karplus-Strong, vectorized per period) ----------
_ks_cache = {}

def ks_note(m, length=1.2):
    if m not in _ks_cache:
        f0 = midi_hz(m)
        P = int(round(SR / f0))
        n = int(SR * length)
        r = np.random.default_rng(m)
        buf = r.uniform(-1, 1, P)
        buf = np.convolve(buf, np.ones(4) / 4, mode="same")  # softer pick
        out = np.zeros(n + P + 1)
        out[:P] = buf
        decay = 0.994
        i = P
        while i < n:
            j = min(i + P, n)
            prev = out[i - P:j - P + 1]
            out[i:j] = decay * 0.5 * (prev[:-1] + prev[1:])[: j - i]
            i = j
        sig = out[:n]
        tt = np.arange(n) / SR
        sig *= np.clip((length - tt) / 0.25, 0, 1)
        _ks_cache[m] = sig / (np.max(np.abs(sig)) + 1e-9)
    return _ks_cache[m]


def add(dst, src, start, gain):
    i = int(start * SR)
    if i >= len(dst):
        return
    j = min(len(dst), i + len(src))
    dst[i:j] += gain * src[: j - i]


piano = np.zeros(N)
guitar = np.zeros(N)

total_bars = int(DUR / BAR) + 1
# Bouncy syncopated figure on a 16th grid (dotted-eighth + sixteenth feel)
SIXTEENTH = BEAT / 4
GRID = [0, 3, 4, 6, 8, 11, 12, 14]
ORDER = ["r", "5", "3", "5", "r8", "5", "3", "8"]

for b in range(total_bars):
    bar_t = b * BAR
    for e, pos in enumerate(GRID):
        st = bar_t + pos * SIXTEENTH
        if st >= DUR - 3.0:
            break
        root, third, fifth = chord_at(st + 0.01)
        m = {"r": root, "3": third, "5": fifth, "r8": root + 12, "8": root + 12}[ORDER[e]]
        # brighter register: notes folded into E4..A5 (same key, octave moves only)
        while m > 81:
            m -= 12
        while m < 64:
            m += 12
        vel = 0.8 + 0.15 * rng.random() - (0.12 if pos % 4 else 0.0)
        add(piano, piano_note(m), max(0, st + rng.normal(0, 0.006)), vel)
    # guitar picking from bar 1, eighth notes, octave lower
    for q in range(8):
        st = bar_t + q * BEAT / 2
        if st >= DUR - 3.0:
            break
        ch = chord_at(st + 0.01)
        m = [ch[0], ch[2], ch[1], ch[2]][q % 4]
        while m < 52:
            m += 12
        add(guitar, ks_note(m), max(0, st + rng.normal(0, 0.005)), (0.6 if q % 2 == 0 else 0.42) + 0.1 * rng.random())

# final soft tonic piano chord
for m in (64, 67, 72, 76):
    add(piano, piano_note(m, 1.4), DUR - 3.0, 0.6)

tt_all = np.arange(N) / SR
# ---------- mix ----------
def pan(x, p):  # p in [-1,1]
    ang = (p + 1) * np.pi / 4
    return x * np.cos(ang), x * np.sin(ang)

pL, pR = pan(piano * 1.0, -0.25)
gL, gR = pan(guitar * 0.4, 0.3)
L = pL + gL
R = pR + gR


def reverb(x, taps):
    y = x.copy()
    for d, g in taps:
        n = int(d * SR)
        y[n:] += g * x[:-n]
    return y

L = reverb(L, [(0.023, 0.28), (0.041, 0.22), (0.067, 0.16), (0.097, 0.11), (0.131, 0.08), (0.173, 0.05)])
R = reverb(R, [(0.029, 0.28), (0.047, 0.22), (0.073, 0.16), (0.103, 0.11), (0.139, 0.08), (0.181, 0.05)])


def band(x, lo=90.0, hi=9000.0):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    hp = 1 / np.sqrt(1 + (lo / np.maximum(f, 1e-3)) ** 4)
    lp = 1 / np.sqrt(1 + (f / hi) ** 4)
    return np.fft.irfft(X * hp * lp, n=len(x))

L, R = band(L), band(R)

fade = np.ones(N)
fi, fo = int(FADE_IN * SR), int(FADE_OUT * SR)
fade[:fi] = np.linspace(0, 1, fi) ** 2
fade[N - fo:] = np.linspace(1, 0, fo) ** 2
L *= fade
R *= fade


def write(path, L, R):
    st = np.stack([L, R], axis=1)
    pcm = np.clip(st, -1, 1)
    pcm = (pcm * 32767).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def measure_lufs(path):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-af", "ebur128", "-f", "null", "-"],
                       capture_output=True, text=True)
    vals = re.findall(r"I:\s+(-?[\d.]+) LUFS", r.stderr)
    return float(vals[-1])

os.makedirs(os.path.dirname(OUT), exist_ok=True)
pk = max(np.max(np.abs(L)), np.max(np.abs(R)))
L, R = L / pk * 0.5, R / pk * 0.5
write(OUT, L, R)
for _ in range(2):
    g = 10 ** ((TARGET_LUFS - measure_lufs(OUT)) / 20)
    L, R = L * g, R * g
    pk = max(np.max(np.abs(L)), np.max(np.abs(R)))
    if pk > 10 ** (-3.5 / 20):
        raise SystemExit(f"peak too high at target loudness: {20*np.log10(pk):.1f} dBFS")
    write(OUT, L, R)
print("wrote", os.path.abspath(OUT), "LUFS", measure_lufs(OUT), "peak dBFS", round(20 * np.log10(pk), 2))
