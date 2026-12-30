#!/usr/bin/env python3
"""Voxi Lite Hindi TTS backend for shorts-v2 (NatkhatToons).

Noviqo ear-approved 2026-12-31. Casting (locked): Ramu=arjun,
customer=varun, wife/Sita=payal. Scene JSON may override per character via
voice.casting, per beat via beat.voice, and add emotion via beat.emotion
(arjun/payal emotion styles only, e.g. "happy-soft" -> "arjun@happy-soft";
voices without emotion styles fall back to the base voice with a warning).

Voxi Lite is Apache-2.0 (code + weights); LICENSE + NOTICE travel with the
model copy (see integration patch pipeline/shorts-v2/voxi-licence/).
Model location: $VOXI_MODEL_DIR, else the caller-provided default.
Built-in Hindi TTS is NOT used here; engine keeps it behind an explicit
fallback flag only.
"""
import hashlib
import os
import sys
import time
from pathlib import Path

import numpy as np

DEFAULT_CASTING = {"ramu": "arjun", "customer": "varun",
                   "wife": "payal", "sita": "payal", "narrator": "arjun"}
EMOTION_VOICES = {"arjun", "payal"}  # only these have @emotion styles in 1.1.6
SR = 24000

_tts = None
_loaded_dir = None
STATS = []  # per-line dicts: speaker, voice, audio_s, synth_s, rtf
LOAD_S = None


def _load(model_dir):
    global _tts, _loaded_dir, LOAD_S
    model_dir = Path(model_dir)
    if _tts is not None and _loaded_dir == model_dir:
        return _tts
    if not (model_dir / "voxi.py").exists():
        raise RuntimeError(
            f"Voxi model not found at {model_dir} (no voxi.py). "
            "Set VOXI_MODEL_DIR to the downloaded voxi-lite model dir.")
    if str(model_dir) not in sys.path:
        sys.path.insert(0, str(model_dir))
    from voxi import VoxiLite
    t0 = time.time()
    threads = int(os.environ.get("VOXI_THREADS", "4"))
    _tts = VoxiLite(model_dir=str(model_dir), threads=threads)
    _loaded_dir = model_dir
    LOAD_S = time.time() - t0
    print(f"VOXI model loaded dir={model_dir} load_s={LOAD_S:.1f} threads={threads}", flush=True)
    return _tts


def resolve_voice(speaker, beat, voice_cfg):
    casting = dict(DEFAULT_CASTING)
    casting.update((voice_cfg or {}).get("casting", {}))
    voice = (beat or {}).get("voice") or casting.get(speaker, "arjun")
    emotion = (beat or {}).get("emotion")
    if emotion and "@" not in voice:
        if voice in EMOTION_VOICES:
            voice = f"{voice}@{emotion}"
        else:
            print(f"WARN voxi: voice {voice!r} has no emotion styles; "
                  f"ignoring emotion={emotion!r}")
    return voice


def synth_line(text, speaker, beat, voice_cfg, default_model_dir):
    """Synthesize one Hindi dialogue line; returns float32 mono @24kHz."""
    model_dir = os.environ.get("VOXI_MODEL_DIR", str(default_model_dir))
    tts = _load(model_dir)
    voice = resolve_voice(speaker, beat, voice_cfg)
    known = getattr(tts, "voices", None)
    if known and voice not in known:
        base = voice.split("@")[0]
        if base in known:
            print(f"WARN voxi: voice {voice!r} not in model; using {base!r}")
            voice = base
        else:
            raise RuntimeError(f"Voxi voice {voice!r} not in model voices")
    # Disk cache keyed by (text, voice): re-renders/re-runs skip synth.
    # $VOXI_CACHE_DIR, else <model_dir>/../voxi-cache. CI caches this dir.
    cache_dir = Path(os.environ.get(
        "VOXI_CACHE_DIR", str(Path(model_dir).parent / "voxi-cache")))
    key = hashlib.sha256(f"hi|{voice}|{text}".encode()).hexdigest()
    cache_file = cache_dir / f"{key}.npy"
    t0 = time.time()
    if cache_file.exists():
        wav = np.load(cache_file).astype(np.float32).flatten()
        synth_s = time.time() - t0
        print(f"VOXI cache hit speaker={speaker} voice={voice}", flush=True)
    else:
        wav = np.asarray(tts.synthesize(text, lang="hi", voice=voice),
                         dtype=np.float32).flatten()
        synth_s = time.time() - t0
        if wav.size and np.isfinite(wav).all():
            cache_dir.mkdir(parents=True, exist_ok=True)
            np.save(cache_file, wav)
    if wav.size == 0 or not np.isfinite(wav).all() or np.abs(wav).max() < 1e-4:
        raise RuntimeError(f"Voxi synth produced empty/silent audio "
                           f"(speaker={speaker} voice={voice})")
    audio_s = len(wav) / SR
    rtf = synth_s / audio_s if audio_s else float("inf")
    STATS.append({"speaker": speaker, "voice": voice,
                  "audio_s": round(audio_s, 2), "synth_s": round(synth_s, 1),
                  "rtf": round(rtf, 2)})
    print(f"VOXI line speaker={speaker} voice={voice} audio_s={audio_s:.2f} "
          f"synth_s={synth_s:.1f} rtf={rtf:.2f}", flush=True)
    return wav


def stats_summary():
    if not STATS:
        return None
    audio = sum(s["audio_s"] for s in STATS)
    synth = sum(s["synth_s"] for s in STATS)
    return {"lines": len(STATS), "model_load_s": round(LOAD_S, 1) if LOAD_S else None,
            "audio_s": round(audio, 2), "synth_s": round(synth, 1),
            "rtf_synth_per_audio": round(synth / audio, 2) if audio else None,
            "per_line": list(STATS)}
