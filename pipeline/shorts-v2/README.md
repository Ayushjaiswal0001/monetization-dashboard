# shorts-v2 (repo module: pipeline/shorts-v2/)

Locked-style vertical Shorts engine: scene JSON -> dedupe/title guard -> render
(narration-timed animated beats, voice+BGM+SFX mandatory) -> QC gates ->
pre-upload report. Approved proof Shorts: 2026-12-30 (Biohacker / Nexus / Natkhat).

## Run
```bash
# English scenes (Biohacker/Nexus) — Kokoro env:
pip install -r requirements-en.txt
# Hindi scenes (Natkhat) — Voxi env (separate venv: numpy<2 vs kokoro numpy>=2):
pip install --extra-index-url https://download.pytorch.org/whl/cpu -r requirements.txt
# Python 3.11; + system: ffmpeg, fonts-dejavu-core, fonts-noto-core
python3 make_short.py scenes/biohacker.json
# exit 0 = guard CLEAR + QC pass | exit 2 = guard BLOCKED (no render) | exit 3 = QC fail
```
Output: `$SHORTS_V2_OUT/<slug>.mp4`, `<slug>-contact.jpg`,
`<slug>-preupload-report.{json,md}`. Rendering never uploads or schedules;
that is `scripts/shorts-v2-queue.mjs` (private-test by default).

## Env (names only; values live in Actions secrets / local env)
| Var | Default | Purpose |
|---|---|---|
| `SHORTS_V2_OUT` | `pipeline/shorts-v2/out` | mp4 + reports |
| `SHORTS_V2_WORK` | `pipeline/shorts-v2/work` | scratch frames/audio |
| `SHORTS_V2_DATA_DIR` | `pipeline/shorts-v2/data` | catalogue.json + title-rotation-log.json |
| `KOKORO_MODEL_DIR` | `pipeline/shorts-v2/models` | kokoro-v1.0.onnx + voices-v1.0.bin (not in git; see below) |
| `NEXUS_ASSETS_DIR` | `pipeline/shorts-v2/assets/nexus` | licensed stock photos + licence log |
| `VOXI_MODEL_DIR` | `pipeline/shorts-v2/models/voxi-lite` | Voxi Lite Hindi model (workflow downloads+caches to `.cache/voxi-lite`) |
| `VOXI_THREADS` | `4` | Voxi CPU threads |
| `VOXI_CACHE_DIR` | `<model_dir>/../voxi-cache` (workflow: `.cache/voxi-synth`) | per-line synth cache, keyed by text+voice |
| `KOKORO_MODEL_URL` / `KOKORO_VOICES_URL` | pinned public v1.0 URLs (repo vars) | English model download, SHA256-verified in workflow |
| `HF_HUB_DISABLE_XET` | `1` in workflow | HF download mode |
| `HF_TOKEN` | *(optional secret)* | only to avoid anonymous HF throttling |
| `HINDI_TTS_CMD` / `HINDI_TTS_FALLBACK` | *(unset)* | built-in Hindi fallback-flag only; see below |
| `FFMPEG_BIN` / `FFPROBE_BIN` | `ffmpeg` / `ffprobe` | binaries |
| `SHORTS_V2_FONT_*` | system font paths | font overrides |

## Known blockers (do not paper over)
1. **Hindi TTS — solved (Voxi Lite, ear-approved 2026-12-31)**: casting
   Ramu=arjun, customer=varun, wife/Sita=payal; scene `voice.engine=
   "voxi-hindi"`, per-beat `emotion` tags. Workflow downloads the Hindi
   subset (ungated HF), caches it, patches config to drop Kokoro EN voices
   (`patch_voxi_config.py`), verifies LICENSE+NOTICE (copies in
   `voxi-licence/`). Benchmark: `voxi_benchmark.py` / workflow input
   `run_voxi_benchmark` (warn RTF>2, fail RTF>8). Built-in Hindi TTS via
   `HINDI_TTS_CMD` is explicit-fallback-flag only, never a silent swap.
2. **Kokoro model hosting — solved**: workflow downloads the pinned public
   `model-files-v1.0` assets (repo vars `KOKORO_MODEL_URL`/`KOKORO_VOICES_URL`
   with those defaults), SHA256-verifies, and caches them. No hosting needed.
3. **Nexus assets**: photos are licensed stock (Pexels-type). The licence log
   must travel with the photos — see `assets/nexus/README.md`. No photo enters
   the repo/R2 without a licence-log row.

## Data refresh
`data/catalogue.json` = existing public titles per channel (dedupe source of
truth); `data/title-rotation-log.json` = last format used per channel
(appended by guard on QC pass). Refresh catalogue from the channels' public
listings before each batch (spec in docs/SHORTS-V2-INTEGRATION.md); a stale
catalogue is how duplicate titles shipped before.
