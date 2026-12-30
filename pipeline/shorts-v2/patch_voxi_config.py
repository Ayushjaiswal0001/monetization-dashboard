#!/usr/bin/env python3
"""Patch a downloaded Voxi Lite model dir for Hindi-only CI use.

Drops `kokoro_voices` (English Kokoro voices) from config.json so the
loader never imports the `kokoro` package or needs the kokoro/* weights,
and drops `voice_decoders` (nila/meera own-decoder voices) + those voices
from the voices list, since CI does not download their decoder/voice/
writer files and VoxiLite loads every voice_decoders file at init.
That is what lets CI download the Hindi subset only. Idempotent.
Usage: python3 patch_voxi_config.py <model_dir>
"""
import json
import sys
from pathlib import Path

REQUIRED = ("arjun", "varun", "payal")  # locked Natkhat casting


def main(model_dir):
    cfg_path = Path(model_dir) / "config.json"
    cfg = json.loads(cfg_path.read_text())
    removed = cfg.pop("kokoro_voices", None)
    decoders = cfg.pop("voice_decoders", None) or {}
    drop_voices = set(decoders.keys())
    voices = [v for v in cfg.get("voices", [])
              if v.split("@")[0] not in drop_voices]
    cfg["voices"] = voices
    missing = [v for v in REQUIRED if v not in voices]
    if missing:
        raise SystemExit(f"Voxi config missing locked voices {missing} in {cfg_path}")
    cfg_path.write_text(json.dumps(cfg, ensure_ascii=False, indent=1))
    print(f"voxi config patched: kokoro_voices removed={removed is not None} "
          f"voice_decoders dropped={sorted(drop_voices)} "
          f"voices={len(voices)} casting={REQUIRED} present")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "models/voxi-lite")
