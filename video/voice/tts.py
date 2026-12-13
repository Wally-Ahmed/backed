#!/usr/bin/env python3
"""Narration track for the Backed demo video (leg V).

Run from video/:
  python3 voice/tts.py audition --provider openai --beat b07 --voices cedar,verse,ash
  python3 voice/tts.py all --provider openai --voice cedar
  python3 voice/tts.py all --provider elevenlabs --voice <voice_id>      (UNTESTED until a key exists)
  python3 voice/tts.py select --provider openai|elevenlabs
  python3 voice/tts.py voices --provider elevenlabs                      (UNTESTED until a key exists)
  python3 voice/tts.py measure <wav> [<wav> ...] [--text-beat b07]
  python3 voice/tts.py check                                             (verify build/voice/*.wav)

Keys: each provider reads exactly ONE variable from ONE file, in-process, at call
time, and puts it straight into the request header. It is never placed in
os.environ, printed, logged or written. Error messages never include headers.
Standard library only (plus numpy for pitch, if present) and the ffmpeg CLI.
"""
from __future__ import annotations

import argparse
import base64
import concurrent.futures as cf
import datetime as dt
import hashlib
import json
import os
import re
import shutil
import subprocess
import threading
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request
import wave
from pathlib import Path

VIDEO = Path(__file__).resolve().parent.parent
VOICE_SRC = VIDEO / "voice"
PINNED = VOICE_SRC / "pinned"
BEATS_JSON = VIDEO / "script" / "beats.json"
OUT = VIDEO / "build" / "voice"
LEDGER = VIDEO / "qc" / "spend-ledger.md"

OPENAI_ENV = Path.home() / ".claude" / "mcp-servers" / "gpt-subagents-api" / ".env"
OPENAI_VAR = "OPENAI_API_KEY"
ELEVEN_ENV = VIDEO.parent / ".env"
ELEVEN_VAR = "ELEVENLABS_API_KEY"

TARGET_LUFS = -19.0
TARGET_TP = -2.0
KEEP_SILENCE = 0.08  # seconds kept at each end after trimming

OPENAI_MODEL = "gpt-4o-mini-tts"
OPENAI_INSTRUCTIONS = (
    "Voice: an ordinary American man in his thirties narrating a short product demo video, "
    "neutral General American accent. "
    "Tone: calm, warm and genuinely conversational, like explaining something you built to a "
    "friend sitting next to you. Not an announcer, not a commercial, no sales energy, no "
    "exaggerated enthusiasm, no dramatic movie-trailer delivery. "
    "Pacing: unhurried and steady, about 150 words per minute, with natural short pauses at "
    "commas and slightly longer ones between sentences. "
    "Numbers: say every number and dollar amount clearly and plainly, without rushing them. "
    "Pronunciation: 'Bilt' is said exactly like the word 'built'. 'Whop' rhymes with 'shop'. "
    "'Backed' is said like 'backed' as in 'backed a campaign'."
)
OPENAI_SETTINGS = {"instructions": OPENAI_INSTRUCTIONS, "response_format": "wav"}
# Estimates only (PHASE0 A4): audio output ~ $0.015 per minute, text input $0.60 / 1M tokens.
OPENAI_USD_PER_MIN = 0.015

# ElevenLabs per qc/PHASE0.md B+ (v4 has no `speed`; no SSML breaks). Override model with
# ELEVEN_MODEL_ID / format with ELEVEN_OUTPUT_FORMAT env vars (non-secret) if a probe says so.
ELEVEN_MODEL = os.environ.get("ELEVEN_MODEL_ID", "eleven_v4")
ELEVEN_SETTINGS = {
    "voice_settings": {"stability": 0.5, "similarity_boost": 0.75, "style": 0.0,
                       "use_speaker_boost": True},
    "output_format": os.environ.get("ELEVEN_OUTPUT_FORMAT", "wav_48000"),
    "seed": 4242,
}
ELEVEN_CREDITS_PER_CHAR = float(os.environ.get("ELEVEN_CREDITS_PER_CHAR", "1.0"))  # fallback only
ELEVEN_USD_PER_1K_CHARS = 0.08  # API list price v4/v2 (PHASE0 B+1); credits are what count
ELEVEN_CREDIT_STOP = 11000


# ---------------------------------------------------------------- helpers

def die(msg: str, code: int = 1):
    print(f"ERROR: {msg}", file=sys.stderr)
    sys.exit(code)


def read_one_var(path: Path, var: str) -> str | None:
    """Parse ONE variable from ONE env file. Returns None when absent. Never logs."""
    try:
        text = path.read_text(encoding="utf-8")
    except FileNotFoundError:
        return None
    for line in text.splitlines():
        s = line.strip()
        if s.startswith("export "):
            s = s[7:].lstrip()
        if not s.startswith(var + "="):
            continue
        val = s[len(var) + 1:].strip()
        if len(val) >= 2 and val[0] == val[-1] and val[0] in "'\"":
            val = val[1:-1]
        else:
            val = val.split(" #", 1)[0].strip()
        return val or None
    return None


def load_beats() -> list[dict]:
    data = json.loads(BEATS_JSON.read_text(encoding="utf-8"))
    return data["beats"]


def load_pronounce() -> list[list[str]]:
    p = VOICE_SRC / "pronounce.json"
    if not p.exists():
        return []
    data = json.loads(p.read_text(encoding="utf-8"))
    return data.get("replace", [])


def spoken_text(narration: str) -> str:
    s = narration
    for src, dst in load_pronounce():
        s = s.replace(src, dst)
    return s


def word_count(text: str) -> int:
    return len(re.findall(r"[A-Za-z0-9][A-Za-z0-9'.,-]*", text))


def sha(s: str) -> str:
    return hashlib.sha256(s.encode("utf-8")).hexdigest()


def cache_key(text: str, provider: str, model: str, voice: str, settings: dict) -> str:
    return sha(json.dumps([text, provider, model, voice, settings], sort_keys=True))


def run(cmd: list[str], capture: bool = True) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, capture_output=capture, text=True)


def wav_duration(path: Path) -> float:
    r = run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of",
             "default=nw=1:nk=1", str(path)])
    return float(r.stdout.strip())


def ssl_ctx():
    import ssl
    try:
        import certifi  # type: ignore
        return ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        pass
    for ca in ("/etc/ssl/cert.pem", "/opt/homebrew/etc/ca-certificates/cert.pem"):
        if Path(ca).exists():
            return ssl.create_default_context(cafile=ca)
    return ssl.create_default_context()


SAFE_RESP_HEADERS = ("request-id", "character-cost", "x-character-count", "history-item-id")


def http_json(req: urllib.request.Request, timeout: int = 120, want_headers: bool = False):
    """Returns (status, body) or (status, body, safe_headers). Only whitelisted RESPONSE
    headers are returned; request headers are never echoed."""
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=ssl_ctx()) as resp:
            body = resp.read()
            if want_headers:
                hdrs = {h: resp.headers.get(h) for h in SAFE_RESP_HEADERS if resp.headers.get(h)}
                return resp.status, body, hdrs
            return resp.status, body
    except urllib.error.HTTPError as e:  # body only, never headers
        body = e.read()[:600].decode("utf-8", "replace")
        raise RuntimeError(f"HTTP {e.code}: {body}") from None
    except urllib.error.URLError as e:
        raise RuntimeError(f"network error: {e.reason}") from None


# ---------------------------------------------------------------- ledger

LEDGER_HEADER = (
    "# Spend ledger (Backed demo video)\n\n"
    "One row per paid API call. Costs are ESTIMATES (OpenAI ~$0.015 per audio minute plus "
    "$0.60/1M input tokens; ElevenLabs rough per-character estimate). Cache hits cost nothing.\n\n"
)
TABLE_HEAD = ("| time | provider | model | voice | beat | chars | est. USD | cache | note |\n"
              "|---|---|---|---|---|---|---|---|---|\n")


LEDGER_LOCK = threading.Lock()


def ledger_append(provider, model, voice, beat, chars, usd, cache, extra=""):
    with LEDGER_LOCK:
        _ledger_append(provider, model, voice, beat, chars, usd, cache, extra)


def _ledger_append(provider, model, voice, beat, chars, usd, cache, extra=""):
    LEDGER.parent.mkdir(parents=True, exist_ok=True)
    rows = []
    if LEDGER.exists():
        for line in LEDGER.read_text(encoding="utf-8").splitlines():
            if line.startswith("| 20"):
                rows.append(line)
    t = dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    rows.append(f"| {t} | {provider} | {model} | {voice} | {beat} | {chars} | {usd:.4f} | {cache} | {extra} |")
    total = 0.0
    for r in rows:
        try:
            total += float(r.split("|")[7].strip())
        except (IndexError, ValueError):
            pass
    credits = 0.0
    for r in rows:
        m = re.search(r"credits=([0-9.]+)", r)
        if m and "| elevenlabs |" in r:
            credits += float(m.group(1))
    LEDGER.write_text(LEDGER_HEADER + f"**Running total (estimated): ${total:.4f} over "
                      f"{len(rows)} rows (cache hits logged at $0)**\n\n**ElevenLabs credits used: {credits:.0f} "
                      f"(stop at {ELEVEN_CREDIT_STOP}, hard budget 12,000)**\n\n"
                      + TABLE_HEAD + "\n".join(rows) + "\n",
                      encoding="utf-8")


# ---------------------------------------------------------------- providers

def openai_tts(text: str, voice: str, out_raw: Path):
    key = read_one_var(OPENAI_ENV, OPENAI_VAR)
    if not key:
        die("no OpenAI key found (variable missing in its env file)")
    body = {"model": OPENAI_MODEL, "input": text, "voice": voice,
            "instructions": OPENAI_INSTRUCTIONS, "response_format": "wav"}
    req = urllib.request.Request(
        "https://api.openai.com/v1/audio/speech", data=json.dumps(body).encode(),
        method="POST", headers={"Authorization": "Bearer " + key,
                                "Content-Type": "application/json"})
    del key
    _, data = http_json(req)
    out_raw.write_bytes(data)


def eleven_key() -> str | None:
    return read_one_var(ELEVEN_ENV, ELEVEN_VAR)


def eleven_tts(text: str, voice_id: str, out_raw: Path, align_json: Path,
               prev_text: str | None = None, next_text: str | None = None,
               prev_ids: list[str] | None = None) -> dict:
    """POST /v1/text-to-speech/{voice_id}/with-timestamps (PHASE0 B+2, B+5).
    Returns {"request_id", "credits"} from safe response headers (credits estimated if absent)."""
    key = eleven_key()
    if not key:
        die("no ElevenLabs key yet (ELEVENLABS_API_KEY not in backed-build/.env)")
    used = eleven_credits_used()
    if used + len(text) * ELEVEN_CREDITS_PER_CHAR > ELEVEN_CREDIT_STOP:
        die(f"ElevenLabs credit stop: {used:.0f} used, request would pass {ELEVEN_CREDIT_STOP}")
    fmt = ELEVEN_SETTINGS["output_format"]
    body = {"text": text, "model_id": ELEVEN_MODEL,
            "voice_settings": ELEVEN_SETTINGS["voice_settings"], "seed": ELEVEN_SETTINGS["seed"]}
    if prev_ids:
        body["previous_request_ids"] = prev_ids[-3:]
    if prev_text:
        body["previous_text"] = prev_text
    if next_text:
        body["next_text"] = next_text
    url = (f"https://api.elevenlabs.io/v1/text-to-speech/{urllib.parse.quote(voice_id)}"
           f"/with-timestamps?output_format={fmt}")
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST",
                                 headers={"xi-api-key": key, "Content-Type": "application/json"})
    del key
    _, data, hdrs = http_json(req, timeout=180, want_headers=True)
    resp = json.loads(data)
    audio = base64.b64decode(resp["audio_base64"])
    align_json.write_text(json.dumps({k: resp.get(k) for k in
                                      ("alignment", "normalized_alignment")}, indent=1))
    if fmt.startswith("pcm_"):
        rate = int(fmt.split("_")[1])
        with wave.open(str(out_raw), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(rate)
            w.writeframes(audio)
    else:
        out_raw.write_bytes(audio)
    cc = hdrs.get("character-cost") or hdrs.get("x-character-count")
    credits = float(cc) if cc else len(text) * ELEVEN_CREDITS_PER_CHAR
    return {"request_id": hdrs.get("request-id"), "credits": credits,
            "credits_source": "header" if cc else "estimate"}


def eleven_credits_used() -> float:
    if not LEDGER.exists():
        return 0.0
    tot = 0.0
    for line in LEDGER.read_text(encoding="utf-8").splitlines():
        if line.startswith("| 20") and "| elevenlabs |" in line:
            m = re.search(r"credits=([0-9.]+)", line)
            if m:
                tot += float(m.group(1))
    return tot


def eleven_get(path: str, query: dict | None = None):
    key = eleven_key()
    if not key:
        return None
    url = "https://api.elevenlabs.io" + path + ("?" + urllib.parse.urlencode(query, doseq=True)
                                                if query else "")
    req = urllib.request.Request(url, headers={"xi-api-key": key})
    del key
    _, data = http_json(req)
    return json.loads(data)


def cmd_probe(args):
    """One tiny request: learns credits per char and whether the output format is allowed."""
    text = args.text
    out = OUT / "elevenlabs" / "probe"
    out.mkdir(parents=True, exist_ok=True)
    info = eleven_tts(text, args.voice, out / "probe.raw.wav", out / "probe.align.json")
    ledger_append("elevenlabs", ELEVEN_MODEL, args.voice, "probe", len(text),
                  info["credits"] * ELEVEN_USD_PER_1K_CHARS / 1000, "miss",
                  extra=f"credits={info['credits']} ({info['credits_source']})")
    print(json.dumps({"model": ELEVEN_MODEL, "format": ELEVEN_SETTINGS["output_format"],
                      "chars": len(text), "credits": info["credits"],
                      "credits_source": info["credits_source"],
                      "credits_per_char": round(info["credits"] / len(text), 3),
                      "request_id_present": bool(info["request_id"]),
                      "duration": wav_duration(out / "probe.raw.wav")}))


def eleven_voices(args):
    """Own voices (GET /v1/voices) plus shared library search, premade flagged."""
    if not eleven_key():
        print("no ElevenLabs key yet (ELEVENLABS_API_KEY not in backed-build/.env)")
        return
    keep = ("voice_id", "public_owner_id", "name", "category", "labels", "accent", "age",
            "gender", "use_case", "descriptive", "usage_character_count_1y", "cloned_by_count",
            "free_users_allowed", "preview_url", "description")
    own = eleven_get("/v1/voices") or {}
    rows = [{k: v.get(k) for k in keep if k in v} for v in own.get("voices", [])]
    print(f"== own voices: {len(rows)}")
    for r in rows:
        print(f"{r.get('voice_id')}  {r.get('name')!r:40} cat={r.get('category')} "
              f"labels={r.get('labels')}")
    shared = []
    q = {"page_size": "40", "gender": "male", "accent": "american", "language": "en",
         "sort": args.sort}
    if args.search:
        q["search"] = args.search
    if args.category:
        q["category"] = args.category
    if args.use_case:
        q["use_cases"] = args.use_case
    try:
        sv = eleven_get("/v1/shared-voices", q) or {}
        shared = [{k: v.get(k) for k in keep if k in v} for v in sv.get("voices", [])]
    except RuntimeError as e:
        print(f"shared-voices failed: {e}")
    shared = [r for r in shared if r.get("category") != "premade"]
    print(f"== shared library (non-premade): {len(shared)}")
    for r in shared:
        print(f"{r.get('voice_id')}  {r.get('name')!r:45} cat={r.get('category')} "
              f"age={r.get('age')} use={r.get('use_case')} desc={r.get('descriptive')} "
              f"used1y={r.get('usage_character_count_1y')} owner={r.get('public_owner_id')}")
    out = OUT / "elevenlabs" / "voices-search.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({"own": rows, "shared": shared, "query": q}, indent=1))
    print(f"wrote {out.relative_to(VIDEO)}")


# ---------------------------------------------------------------- audio post

def loudnorm_measure(path: Path, pre: str) -> dict:
    r = run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af",
             f"{pre}loudnorm=I={TARGET_LUFS}:TP={TARGET_TP}:LRA=11:print_format=json",
             "-f", "null", "-"])
    m = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", r.stderr, re.S)
    if not m:
        raise RuntimeError("loudnorm measure failed")
    return json.loads(m.group(0))


def lead_silence(path: Path) -> float:
    r = run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af",
             "silencedetect=noise=-50dB:d=0.01", "-f", "null", "-"])
    m = re.search(r"silence_start: (-?[0-9.e-]+)\s.*?silence_end: ([0-9.]+)", r.stderr, re.S)
    if m and float(m.group(1)) <= 0.001:
        return float(m.group(2))
    return 0.0


def write_final_alignment(raw: Path, align: Path, tempo: float):
    """Map raw alignment times onto the post-processed file: minus trimmed lead, / tempo."""
    if not align.exists():
        return
    shift = max(0.0, lead_silence(raw) - KEEP_SILENCE)
    data = json.loads(align.read_text())
    out = {"tempo": tempo, "lead_trim_s": round(shift, 3)}
    for k in ("alignment", "normalized_alignment"):
        a = data.get(k)
        if not a:
            continue
        out[k] = {"characters": a["characters"]}
        for f in ("character_start_times_seconds", "character_end_times_seconds"):
            out[k][f] = [round(max(0.0, t - shift) / tempo, 3) for t in a[f]]
    align.with_name(align.name.replace(".align.json", ".align.final.json")).write_text(
        json.dumps(out))


def post_process(raw: Path, out: Path, tempo: float = 1.0):
    """Trim silence to ~80 ms each end, two-pass loudnorm to -19 LUFS / -2 dBTP, 48 kHz mono s16."""
    trim = (f"silenceremove=start_periods=1:start_threshold=-50dB:start_silence={KEEP_SILENCE},"
            f"areverse,silenceremove=start_periods=1:start_threshold=-50dB:"
            f"start_silence={KEEP_SILENCE},areverse,")
    if abs(tempo - 1.0) > 1e-6:
        trim += f"atempo={tempo},"
    m = loudnorm_measure(raw, trim)
    ln = (f"loudnorm=I={TARGET_LUFS}:TP={TARGET_TP}:LRA=11:measured_I={m['input_i']}:"
          f"measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:"
          f"measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true")
    r = run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(raw), "-af",
             trim + ln, "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le", str(out)])
    if r.returncode != 0:
        raise RuntimeError("ffmpeg post-process failed: " + r.stderr[-400:])


# ---------------------------------------------------------------- render

def provider_cfg(provider: str):
    if provider == "openai":
        return OPENAI_MODEL, OPENAI_SETTINGS
    if provider == "elevenlabs":
        return ELEVEN_MODEL, ELEVEN_SETTINGS
    die(f"unknown provider {provider}")


def render_one(provider: str, voice: str, beat_id: str, text: str, out_dir: Path,
               out_name: str, prev_text=None, next_text=None, tempo: float = 1.0,
               prev_ids=None) -> dict:
    model, settings = provider_cfg(provider)
    key = cache_key(text, provider, model, voice, settings)
    out_dir.mkdir(parents=True, exist_ok=True)
    raw = out_dir / f"{out_name}.raw.wav"
    final = out_dir / f"{out_name}.wav"
    meta = out_dir / f"{out_name}.json"
    if final.exists() and raw.exists() and meta.exists():
        try:
            old = json.loads(meta.read_text())
            if old.get("key") == key:
                ledger_append(provider, model, voice, beat_id, len(text), 0.0, "hit")
                if abs(old.get("tempo", 1.0) - tempo) > 1e-6:  # post-only change, no API call
                    post_process(raw, final, tempo)
                    write_final_alignment(raw, out_dir / f"{out_name}.align.json", tempo)
                    old["tempo"] = tempo
                    old["duration"] = round(wav_duration(final), 3)
                    meta.write_text(json.dumps(old, indent=1))
                return old
        except json.JSONDecodeError:
            pass
    extra, el = "", {}
    if provider == "openai":
        openai_tts(text, voice, raw)
    else:
        el = eleven_tts(text, voice, raw, out_dir / f"{out_name}.align.json", prev_text,
                        next_text, prev_ids)
        extra = f"credits={el['credits']} ({el['credits_source']})"
    post_process(raw, final, tempo)
    write_final_alignment(raw, out_dir / f"{out_name}.align.json", tempo)
    dur_raw = wav_duration(raw)
    if provider == "openai":
        usd = dur_raw / 60 * OPENAI_USD_PER_MIN + (len(text) / 4) * 0.6e-6
    else:
        usd = el["credits"] / 1000 * ELEVEN_USD_PER_1K_CHARS
    ledger_append(provider, model, voice, beat_id, len(text), usd, "miss", extra)
    info = {"key": key, "beat": beat_id, "provider": provider, "model": model, "voice": voice,
            "text": text, "raw_duration": round(dur_raw, 3), "tempo": tempo,
            "request_id": el.get("request_id"),
            "duration": round(wav_duration(final), 3)}
    meta.write_text(json.dumps(info, indent=1))
    return info


def cmd_audition(args):
    beats = {b["id"]: b for b in load_beats()}
    b = beats.get(args.beat) or die(f"no beat {args.beat}")
    text = spoken_text(b["narration"])
    out_dir = OUT / "audition"
    voices = [v.strip() for v in args.voices.split(",") if v.strip()]
    with cf.ThreadPoolExecutor(4) as ex:
        futs = {ex.submit(render_one, args.provider, v, b["id"], text, out_dir / ".work",
                          f"{args.provider}-{v}-{b['id']}"): v for v in voices}
        for f in cf.as_completed(futs):
            v = futs[f]
            try:
                f.result()
            except Exception as e:  # noqa: BLE001
                print(f"{v}: FAILED {e}")
                continue
            src = out_dir / ".work" / f"{args.provider}-{v}-{b['id']}.wav"
            dst = out_dir / f"{args.provider}-{v}-{b['id']}.wav"
            shutil.copyfile(src, dst)
            print(f"{v}: {dst.relative_to(VIDEO)}")


def cmd_all(args):
    df = shutil.disk_usage("/")
    if df.free < 0.8e9:  # stop line moved to 0.8 GB by the sub-conductor (12/13 ~4:55 AM)
        die(f"only {df.free/1e9:.2f} GB free, below 0.8 GB; stopping")
    beats = load_beats()
    PINNED.mkdir(parents=True, exist_ok=True)
    texts = [spoken_text(b["narration"]) for b in beats]
    for b, t in zip(beats, texts):
        (PINNED / f"{b['id']}.txt").write_text(
            f"# beat {b['id']} narration (on-page): {b['narration']}\n{t}\n", encoding="utf-8")
    pdir = OUT / args.provider / safe(args.voice)
    results = {}
    errors = {}
    only = set(args.only.split(",")) if args.only else None
    if args.provider == "openai":
        with cf.ThreadPoolExecutor(5) as ex:
            futs = {ex.submit(render_one, "openai", args.voice, b["id"], t, pdir, b["id"],
                              None, None, args.tempo): b["id"]
                    for b, t in zip(beats, texts) if not only or b["id"] in only}
            for f in cf.as_completed(futs):
                bid = futs[f]
                try:
                    results[bid] = f.result()
                except Exception as e:  # noqa: BLE001
                    errors[bid] = str(e)
                    print(f"{bid}: FAILED {e}")
    else:
        # sequential for request stitching (PHASE0 B+5): previous_request_ids + next_text
        prev_ids: list[str] = []
        for i, (b, t) in enumerate(zip(beats, texts)):
            if only and b["id"] not in only:
                continue
            next_t = texts[i + 1] if i + 1 < len(texts) else None
            prev_t = texts[i - 1] if i > 0 else None
            try:
                r = render_one("elevenlabs", args.voice, b["id"], t, pdir, b["id"],
                               None if (prev_ids and args.stitch) else prev_t, next_t,
                               args.tempo, prev_ids if args.stitch else None)
            except SystemExit:
                raise
            except Exception as e:  # noqa: BLE001
                errors[b["id"]] = str(e)
                print(f"{b['id']}: FAILED {e}")
                continue
            results[b["id"]] = r
            if r.get("request_id"):
                prev_ids = (prev_ids + [r["request_id"]])[-3:]
            print(f"{b['id']}: {r['duration']} s")
    model, settings = provider_cfg(args.provider)
    pman = {"provider": args.provider, "voice": args.voice, "model": model,
            "settings": dict(settings, post_tempo=args.tempo), "beats": []}
    for b in beats:
        if b["id"] in results:
            r = results[b["id"]]
            pman["beats"].append({"id": b["id"], "path": f"build/voice/{b['id']}.wav",
                                  "duration": r["duration"],
                                  "text_sha256": sha(b["narration"]),
                                  "spoken_sha256": sha(r["text"])})
    (pdir / "manifest.json").write_text(json.dumps(pman, indent=1))
    if errors:
        die(f"{len(errors)} beats failed; provider manifest written, not selected")
    if only:
        print(f"rendered only {sorted(only)}; manifest partial, NOT selected")
        return
    (OUT / args.provider / "current.txt").write_text(safe(args.voice) + "\n")
    if args.no_select:
        print(f"rendered {args.provider}/{args.voice}; NOT selected (--no-select)")
        return
    select(args.provider, args.voice)


def safe(v: str) -> str:
    return re.sub(r"[^A-Za-z0-9_.-]", "_", v)


def select(provider: str, voice: str | None = None):
    if not voice:
        cur = OUT / provider / "current.txt"
        if not cur.exists():
            die(f"no renders for {provider} yet (run `all --provider {provider}` first)")
        voice = cur.read_text().strip()
    pdir = OUT / provider / safe(voice)
    man_p = pdir / "manifest.json"
    if not man_p.exists():
        die(f"no renders for {provider}/{voice} yet (run `all --provider {provider} --voice {voice}`)")
    man = json.loads(man_p.read_text())
    for b in man["beats"]:
        shutil.copyfile(pdir / f"{b['id']}.wav", OUT / f"{b['id']}.wav")
    (OUT / "manifest.json").write_text(json.dumps(man, indent=1))
    total = sum(b["duration"] for b in man["beats"])
    print(f"selected {provider} ({man['voice']}): {len(man['beats'])} beats, "
          f"narration {total:.1f} s, with 0.5 s gaps {total + 0.5 * len(man['beats']):.1f} s")


# ---------------------------------------------------------------- measuring

def read_mono(path: Path):
    import numpy as np
    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td) / "m.wav"
        run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(path), "-ac", "1", "-ar", "16000",
             "-c:a", "pcm_s16le", str(tmp)])
        with wave.open(str(tmp)) as w:
            data = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64)
    return data / 32768.0, 16000


def median_pitch(path: Path) -> float | None:
    import numpy as np
    x, sr = read_mono(path)
    frame, hop = int(0.04 * sr), int(0.01 * sr)
    lo, hi = int(sr / 300), int(sr / 60)
    f0s = []
    gate = 0.05 * np.max(np.abs(x)) if len(x) else 0
    for s in range(0, len(x) - frame - hi, hop):
        seg = x[s:s + frame + hi]
        if np.sqrt(np.mean(seg[:frame] ** 2)) < gate:
            continue
        a = seg[:frame] - seg[:frame].mean()
        best, bestlag = 0.0, 0
        e0 = np.dot(a, a)
        for lag in range(lo, hi):
            b = seg[lag:lag + frame] - seg[lag:lag + frame].mean()
            den = np.sqrt(e0 * np.dot(b, b)) + 1e-12
            c = np.dot(a, b) / den
            if c > best:
                best, bestlag = c, lag
        if best > 0.6 and bestlag:
            f0s.append(sr / bestlag)
    return float(np.median(f0s)) if f0s else None


def pauses(path: Path, noise="-35dB", d=0.18):
    r = run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af",
             f"silencedetect=noise={noise}:d={d}", "-f", "null", "-"])
    durs = [float(m) for m in re.findall(r"silence_duration: ([0-9.]+)", r.stderr)]
    return durs


def peak_and_clip(path: Path):
    import numpy as np
    with wave.open(str(path)) as w:
        d = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16)
    clipped = int(np.sum(np.abs(d.astype(np.int32)) >= 32767))
    peak = float(np.max(np.abs(d))) / 32768 if len(d) else 0
    return peak, clipped


def loudness(path: Path) -> float:
    m = loudnorm_measure(path, "")
    return float(m["input_i"])


WHISPER_MODEL = os.environ.get(
    "WHISPER_MODEL_PATH", "/Users/wally/Documents/School/system/voice/models/ggml-base.en.bin")


def transcribe(path: Path) -> str | None:
    model = WHISPER_MODEL
    if not model or not Path(model).exists() or not shutil.which("whisper-cli"):
        return None
    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td) / "t.wav"
        run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(path), "-ac", "1", "-ar", "16000",
             "-c:a", "pcm_s16le", str(tmp)])
        r = run(["whisper-cli", "-m", model, "-f", str(tmp), "-nt", "-l", "en"])
        return " ".join(r.stdout.split())


def norm_words(s: str) -> list[str]:
    s = re.sub(r"\$(\d[\d,]*)", r"\1 dollars", s.lower())
    s = s.replace(",", "").replace("dollars", "dollar").replace("-", " ")
    return re.findall(r"[a-z0-9']+", s)


def spoken_len(num: str) -> int:
    """Rough count of spoken words for a digit string (e.g. 147 -> 4: one hundred forty seven)."""
    n = int(num.replace(",", ""))
    if n < 20:
        return 1
    if n < 100:
        return 1 if n % 10 == 0 else 2
    if n < 1000:
        return 2 + (spoken_len(str(n % 100)) if n % 100 else 0)
    return spoken_len(str(n // 1000)) + 1 + (spoken_len(str(n % 1000)) if n % 1000 else 0)


def word_errors(ref: str, hyp: str) -> tuple[int, int]:
    a, b = norm_words(ref), norm_words(hyp)
    dp = list(range(len(b) + 1))
    for i in range(1, len(a) + 1):
        prev, dp[0] = dp[0], i
        for j in range(1, len(b) + 1):
            cur = dp[j]
            dp[j] = min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] != b[j - 1]))
            prev = cur
    return dp[len(b)], len(a)


def measure(path: Path, narration: str | None) -> dict:
    dur = wav_duration(path)
    info = {"file": str(path.relative_to(VIDEO)) if path.is_relative_to(VIDEO) else str(path),
            "duration": round(dur, 2)}
    if narration:
        info["wps"] = round(word_count(narration) / dur, 2)
        sp = spoken_text(narration)
        sp = re.sub(r"\d[\d,]*", lambda m: " ".join(["n"] * spoken_len(m.group(0))), sp)
        info["spoken_wps"] = round(len(sp.replace("-", " ").split()) / dur, 2)
    p = pauses(path)
    info["pauses"] = len(p)
    info["pause_total"] = round(sum(p), 2)
    info["longest_pause"] = round(max(p), 2) if p else 0
    info["median_f0_hz"] = round(median_pitch(path) or 0, 1)
    pk, cl = peak_and_clip(path)
    info["peak"] = round(pk, 3)
    info["clipped_samples"] = cl
    info["lufs"] = round(loudness(path), 1)
    hyp = transcribe(path)
    if hyp is not None:
        info["transcript"] = hyp
        if narration:
            e, n = word_errors(narration, hyp)
            info["word_errors"] = f"{e}/{n}"
    return info


def cmd_measure(args):
    beats = {b["id"]: b for b in load_beats()}
    narration = beats[args.text_beat]["narration"] if args.text_beat else None
    for f in args.files:
        print(json.dumps(measure(Path(f).resolve(), narration)))


def cmd_check(args):
    man = json.loads((OUT / "manifest.json").read_text())
    beats = {b["id"]: b for b in load_beats()}
    total = 0.0
    bad = []
    for b in man["beats"]:
        p = VIDEO / b["path"]
        nar = beats[b["id"]]["narration"]
        if sha(nar) != b["text_sha256"]:
            bad.append(f"{b['id']}: narration changed since render (re-run all)")
        info = measure(p, nar)
        total += info["duration"]
        flag = ""
        if not (2.0 <= info.get("spoken_wps", 0) <= 3.2):
            flag += " WPS-OUT-OF-RANGE"
        if info["clipped_samples"]:
            flag += " CLIPPED"
        if abs(info["lufs"] - TARGET_LUFS) > 1.0:
            flag += " LOUDNESS"
        if flag:
            bad.append(b["id"] + flag)
        print(json.dumps(info) + flag)
    n = len(man["beats"])
    print(f"TOTAL narration {total:.1f} s; with 0.5 s gaps {total + 0.5 * n:.1f} s "
          f"({(total + 0.5 * n) / 60:.2f} min)")
    print("PROBLEMS: " + ("; ".join(bad) if bad else "none"))


RATE_MODEL = "gpt-audio-1.5"


def cmd_rate(args):
    """One chat-completions call with each audition clip as input_audio (text output only)."""
    key = read_one_var(OPENAI_ENV, OPENAI_VAR)
    if not key:
        die("no OpenAI key found")
    content = [{"type": "text", "text": (
        "You are a strict audio producer judging stock text-to-speech narrators for a product "
        "demo video. The listener should not be able to tell it is synthetic. For each labeled "
        "clip, rate 1-10: naturalness (sounds like a real person narrating, not TTS), "
        "american_accent (neutral General American), and real_person (would a viewer believe a "
        "human recorded it). Give one honest sentence each, naming any robotic artifact, odd "
        "stress, rushed numbers or announcer tone. Reply ONLY as JSON: "
        "{\"<label>\": {\"naturalness\": n, \"american_accent\": n, \"real_person\": n, "
        "\"note\": \"...\"}}")}]
    for f in args.files:
        path = Path(f).resolve()
        label = path.stem
        with tempfile.TemporaryDirectory() as td:
            tmp = Path(td) / "r.wav"
            run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(path), "-ac", "1", "-ar",
                 "24000", "-c:a", "pcm_s16le", str(tmp)])
            data = base64.b64encode(tmp.read_bytes()).decode()
        content.append({"type": "text", "text": f"Clip label: {label}"})
        content.append({"type": "input_audio", "input_audio": {"data": data, "format": "wav"}})
    body = {"model": RATE_MODEL, "modalities": ["text"], "store": False,
            "messages": [{"role": "user", "content": content}]}
    req = urllib.request.Request("https://api.openai.com/v1/chat/completions",
                                 data=json.dumps(body).encode(), method="POST",
                                 headers={"Authorization": "Bearer " + key,
                                          "Content-Type": "application/json"})
    del key
    _, data = http_json(req, timeout=180)
    resp = json.loads(data)
    usage = resp.get("usage", {})
    # rough estimate: audio input ~$32/1M, text ~$2.5/1M in, $10/1M out
    det = usage.get("prompt_tokens_details", {}) or {}
    a_in = det.get("audio_tokens", 0) or 0
    t_in = (usage.get("prompt_tokens", 0) or 0) - a_in
    usd = a_in * 32e-6 + t_in * 2.5e-6 + (usage.get("completion_tokens", 0) or 0) * 10e-6
    ledger_append("openai", RATE_MODEL, "-", "rate:" + ",".join(Path(f).stem for f in args.files),
                  0, usd, "miss")
    txt = resp["choices"][0]["message"].get("content")
    out = OUT / "audition" / "model-rating.json"
    out.write_text(json.dumps({"model": RATE_MODEL, "usage": usage, "reply": txt}, indent=1))
    print(txt)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("audition")
    a.add_argument("--provider", default="openai", choices=["openai", "elevenlabs"])
    a.add_argument("--beat", default="b07")
    a.add_argument("--voices", required=True)
    a.set_defaults(fn=cmd_audition)
    a = sub.add_parser("all")
    a.add_argument("--provider", default="openai", choices=["openai", "elevenlabs"])
    a.add_argument("--voice", required=True)
    a.add_argument("--no-select", action="store_true", help="render only, keep current selection")
    a.add_argument("--tempo", type=float, default=1.0, help="ffmpeg atempo after TTS (no re-request)")
    a.add_argument("--only", default=None, help="comma list of beat ids (test renders)")
    a.add_argument("--no-stitch", dest="stitch", action="store_false",
                   help="elevenlabs: previous_text/next_text only, no previous_request_ids")
    a.set_defaults(fn=cmd_all)
    a = sub.add_parser("select")
    a.add_argument("--provider", required=True, choices=["openai", "elevenlabs"])
    a.add_argument("--voice", default=None, help="default: the last voice rendered for that provider")
    a.set_defaults(fn=lambda x: select(x.provider, x.voice))
    a = sub.add_parser("voices")
    a.add_argument("--provider", default="elevenlabs", choices=["elevenlabs"])
    a.add_argument("--search", default=None)
    a.add_argument("--category", default=None, help="e.g. professional, high_quality")
    a.set_defaults(fn=eleven_voices)
    a.add_argument("--sort", default="usage_character_count_1y")
    a.add_argument("--use-case", default=None)
    a = sub.add_parser("probe")
    a.add_argument("--voice", required=True)
    a.add_argument("--text", default="Here is the pantry campaign.")
    a.set_defaults(fn=cmd_probe)
    a = sub.add_parser("measure")
    a.add_argument("files", nargs="+")
    a.add_argument("--text-beat", default=None)
    a.set_defaults(fn=cmd_measure)
    a = sub.add_parser("rate")
    a.add_argument("files", nargs="+")
    a.set_defaults(fn=cmd_rate)
    a = sub.add_parser("check")
    a.set_defaults(fn=cmd_check)
    args = ap.parse_args()
    args.fn(args)


if __name__ == "__main__":
    main()
