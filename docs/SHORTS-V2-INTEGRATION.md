# Shorts v2 integration — operator doc

Status: prepared patch. Merge/push only after the private-test-upload gate
report exists and Noviqo approves (integrate-after-proof rule, 2026-12-30).
Repo route: `Ayushjaiswal0001/monetization-dashboard` (9336 GitHub/Vercel only).

## What replaced what
| Old (broken) | New |
|---|---|
| `scripts/auto-generate-and-queue.mjs` short render (drawtext captions, sine/anullsrc placeholder audio — the blue-box Shorts) | `pipeline/shorts-v2/` engine + `scripts/shorts-v2-queue.mjs` |
| `scripts/run-shorts-pipeline.mjs` (Playwright/edge-tts, gradient fallbacks) + `render-*.ps1` | deleted; no second path |
| `cron-generate.yml` twice-daily auto-generate (disabled manually) | `shorts-v2-render.yml` workflow_dispatch only, no cron initially |

## Flow
```
scene JSON ─> guard (dedupe vs catalogue + title-format rotation)
           ─> render (locked style, narration+BGM+SFX, 1080x1920)
           ─> QC gates (streams/duration/LUFS/motion/near-dup) + contact sheet
           ─> pre-upload report (json+md)
           ─> R2 upload  key: shorts-v2/<channel>/<slug>.mp4
           ─> DEFAULT: print publish-youtube inputs, privacy_status=private
              (no schedule row) ─> verify in Studio
           ─> ONLY with explicit --schedule: POST /api/agent-reach/schedule
```
Guard block = exit 2, QC fail = exit 3; wrapper refuses to queue in both cases
and re-checks the report JSON itself.

## Where rendering runs (honesty)
- **Vercel serverless: cannot render** (no ffmpeg, no Kokoro model, time limits).
  Dashboard stays control plane only.
- **GitHub Actions ubuntu: renders English** (Biohacker/Nexus) — ffmpeg via apt,
  Kokoro ONNX on CPU, model downloaded+cached. Free-tier minutes; one Short is
  a few minutes of runner time.
- **Hindi (Natkhat): Voxi Lite in CI (ear-approved 2026-12-31).** Casting
  Ramu=arjun, customer=varun, wife=payal. Workflow (Python 3.11, CPU torch)
  downloads+caches the Hindi subset, patches config to drop Kokoro EN
  voices, verifies LICENSE+NOTICE. Dispatch with `run_voxi_benchmark=true`
  first to record runner synth RTF (warn >2, fail >8). Built-in Hindi TTS
  (`HINDI_TTS_CMD`) is explicit-fallback-flag only, never a silent swap.

## Env / secrets (names only — never print values)
Render: `SHORTS_V2_OUT`, `SHORTS_V2_WORK`, `SHORTS_V2_DATA_DIR`,
`KOKORO_MODEL_DIR`, `KOKORO_MODEL_URL`, `KOKORO_VOICES_URL`, `NEXUS_ASSETS_DIR`,
`VOXI_MODEL_DIR`, `VOXI_THREADS`, `HF_HUB_DISABLE_XET`, `HF_TOKEN`
(optional), `HINDI_TTS_CMD`/`HINDI_TTS_FALLBACK` (fallback only),
`PYTHON_BIN`, `FFMPEG_BIN`, `FFPROBE_BIN`, `SHORTS_V2_FONT_*`.
Queue/publish: `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`,
`R2_BUCKET`, `R2_PUBLIC_BASE_URL`, `NEXT_PUBLIC_API_URL`, `AGENT_REACH_API_KEY`,
`YOUTUBE_CHANNEL_ID_*` (per channel), plus existing publish-youtube secrets
(`YOUTUBE_CLIENT_ID/SECRET`, per-channel `YOUTUBE_REFRESH_TOKEN_*`).
Schedule contract verified 2026-12-31 against repo source
(`pages/api/agent-reach/schedule.ts`): `Authorization: Bearer
<AGENT_REACH_API_KEY>`, payload `{title, platform, type, channel (YouTube
channel ID), scheduledAt (future ISO + timezone), mediaUrl (public HTTPS),
caption}`; `--schedule` requires `--scheduled-at` and fails before
render/API if anything is missing. Verify exact `R2_*` suffixes against
live env (boolean presence only) before first merge.

## Catalogue refresh (before every batch)
1. List each channel's current public titles (YouTube Studio / public listing).
2. Rewrite `pipeline/shorts-v2/data/catalogue.json` per channel key
   (`nexus-node`, `academic-biohacker`, `natkhat-toons`), normalized-title
   dedupe is done by the guard, raw titles stored as-is.
3. Commit the refresh with the scene batch. A stale catalogue shipped duplicate
   titles before; treat refresh as part of the batch, not optional.
4. `title-rotation-log.json` is appended by the guard on QC pass — commit it
   back after CI runs (or accept format-rotation history living in artifacts
   until a bot-commit step is approved; do not hand-edit to bypass rotation).

## Operator checklist per Short
- [ ] Scene JSON written in locked channel style; title format rotated
- [ ] Catalogue refreshed this batch
- [ ] Dispatch `shorts-v2-render` mode=private-test (or local `--dry-run` first)
- [ ] Contact sheet eyeballed vs approved sample; report guard CLEAR + QC pass
- [ ] Dispatch `publish-youtube` with printed inputs, privacy=private
- [ ] Verify in Studio: correct channel, title, made-for-kids (Natkhat),
      AI disclosure, sources in description (Biohacker/Nexus)
- [ ] Only then schedule (Studio or `--schedule` run for future batches)
