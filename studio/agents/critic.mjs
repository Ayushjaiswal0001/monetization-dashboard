#!/usr/bin/env node
/**
 * Stage 4 - Critic.
 *
 * Automated QA on 04_render.mp4 before upload is allowed:
 *   1. narration audible (volumedetect; not BGM-only, not silent)
 *   2. frames at t=1s, mid, end-1s are not solid, blank, black, or transparent
 *   3. duration matches audio manifest (+/-0.5s) and resolution is 1080x1920 (short) / 1920x1080 (long)
 *   4. writes 05_critic_report.json with status PASS | FAIL and exact reasons
 *
 * Usage: node studio/agents/critic.mjs --job <job_dir>
 */
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { FFMPEG, probeMedia, measureVolume, readJson, writeJson, ensureDir } from '../media.mjs';
import fs from 'node:fs';

function parseArgs(argv) {
  const out = { job: process.env.STUDIO_JOB_DIR || null, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--job') out.job = argv[++i];
    else if (a === '--help' || a === '-h') out.help = true;
    else throw new Error(`Unknown argument: ${a}`);
  }
  return out;
}

function extractRawFrame(file, t, width = 64, height = 114) {
  const r = spawnSync(FFMPEG, [
    '-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1',
    '-vf', `scale=${width}:${height}:flags=bilinear`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-',
  ], { encoding: 'buffer', timeout: 60000, maxBuffer: 16 * 1024 * 1024 });
  if (r.status !== 0 || !r.stdout || r.stdout.length < width * height * 4) {
    throw new Error(`frame extract failed at t=${t}s: ${String(r.stderr || '').slice(-300)}`);
  }
  return r.stdout;
}

function analyzeFrame(file, t) {
  const W = 64, H = 114;
  const buf = extractRawFrame(file, t, W, H);
  const pixels = W * H;
  const lumas = new Array(pixels);
  let lumaSum = 0, lumaSq = 0, nonBlack = 0, opaque = 0;
  for (let i = 0; i < pixels; i++) {
    const r = buf[i * 4], g = buf[i * 4 + 1], b = buf[i * 4 + 2], a = buf[i * 4 + 3];
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    lumas[i] = l;
    lumaSum += l; lumaSq += l * l;
    if (l > 24) nonBlack++;
    if (a > 16) opaque++;
  }
  const mean = lumaSum / pixels;
  const variance = Math.max(0, lumaSq / pixels - mean * mean);
  return {
    t: Number(t.toFixed(2)),
    meanLuma: Number(mean.toFixed(2)),
    lumaVariance: Number(variance.toFixed(2)),
    nonBlackRatio: Number((nonBlack / pixels).toFixed(3)),
    opaqueRatio: Number((opaque / pixels).toFixed(3)),
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) { console.log('Usage: node studio/agents/critic.mjs --job <job_dir>'); return; }
  if (!opts.job) throw new Error('Missing --job <job_dir>.');
  const jobDir = path.resolve(opts.job);
  const renderPath = path.join(jobDir, '04_render.mp4');
  const manifestPath = path.join(jobDir, '03_audio_manifest.json');
  const scriptPath = path.join(jobDir, '01_script.json');

  console.log('=== Stage 4: Critic ===');
  const checks = [];
  const reasons = [];
  const addCheck = (name, pass, detail, failedStage) => {
    checks.push({ name, pass: Boolean(pass), detail });
    if (!pass) reasons.push({ stage: failedStage || 'executor', check: name, reason: detail });
  };

  if (!fs.existsSync(renderPath)) {
    addCheck('render_exists', false, `Missing ${renderPath}`, 'executor');
    const report = { status: 'FAIL', channel: null, format: null, checks, reasons, failedStage: 'executor', uploadBlocked: true, generatedAt: new Date().toISOString() };
    writeJson(path.join(jobDir, '05_critic_report.json'), report);
    console.error('[critic] FAIL: render missing');
    process.exitCode = 1;
    return;
  }

  const manifest = fs.existsSync(manifestPath) ? readJson(manifestPath) : null;
  const script = fs.existsSync(scriptPath) ? readJson(scriptPath) : null;
  const format = (manifest && manifest.format) || (script && script.format) || 'short';
  const expectedWidth = format === 'long' ? 1920 : 1080;
  const expectedHeight = format === 'long' ? 1080 : 1920;
  const expectedDuration = manifest && Number(manifest.totalDuration) ? Number(manifest.totalDuration) : null;

  const media = probeMedia(renderPath);
  const video = media.video || {};
  addCheck('resolution', video.width === expectedWidth && video.height === expectedHeight,
    `got ${video.width}x${video.height}, expected ${expectedWidth}x${expectedHeight}`, 'executor');
  addCheck('video_stream', video.codec === 'h264' || video.codec === 'hevc', `video codec ${video.codec}`, 'executor');
  addCheck('audio_stream', Boolean(media.audio), media.audio ? `audio codec ${media.audio.codec}, ${media.audio.sampleRate} Hz` : 'no audio stream found', 'audio');

  if (expectedDuration) {
    addCheck('duration_matches_audio', Math.abs(media.duration - expectedDuration) <= 0.5,
      `render ${media.duration.toFixed(2)}s vs audio manifest ${expectedDuration.toFixed(2)}s (tolerance 0.5s)`, 'executor');
  } else {
    addCheck('duration_matches_audio', false, '03_audio_manifest.json missing or has no totalDuration', 'audio');
  }

  // 1) Narration audible
  let audioLevels = null;
  if (media.audio) {
    try {
      audioLevels = measureVolume(renderPath);
      const audible = audioLevels.meanDb > -45 && audioLevels.maxDb > -30;
      addCheck('narration_audible', audible,
        `mean_volume ${audioLevels.meanDb} dB, max_volume ${audioLevels.maxDb} dB (need mean > -45 dB and max > -30 dB)`, 'audio');
    } catch (err) {
      addCheck('narration_audible', false, `volumedetect failed: ${err.message}`, 'audio');
    }
  } else {
    addCheck('narration_audible', false, 'no audio stream to measure', 'audio');
  }

  const manifestLines = manifest && Array.isArray(manifest.lines) ? manifest.lines.length : 0;
  addCheck('dialogue_lines_present', manifestLines > 0, `${manifestLines} narration lines in audio manifest`, 'audio');

  // 2) Frame checks at 1s, mid, end-1s
  const dur = media.duration || 0;
  const times = [Math.min(1, Math.max(0, dur - 0.2)), Number((dur / 2).toFixed(2)), Math.max(0, Number((dur - 1).toFixed(2)))];
  const frames = [];
  for (const t of times) {
    try {
      const stats = analyzeFrame(renderPath, t);
      frames.push(stats);
      const notSolid = stats.lumaVariance >= 20;
      const notBlack = stats.nonBlackRatio >= 0.08;
      const notTransparent = stats.opaqueRatio >= 0.95;
      addCheck(`frame_not_blank_t${stats.t}`, notSolid && notBlack && notTransparent,
        `t=${stats.t}s: lumaVariance ${stats.lumaVariance}, nonBlack ${stats.nonBlackRatio}, opaque ${stats.opaqueRatio}`, 'executor');
    } catch (err) {
      addCheck(`frame_not_blank_t${t}`, false, err.message, 'executor');
    }
  }

  const status = reasons.length === 0 ? 'PASS' : 'FAIL';
  const failedStage = reasons.length ? reasons[0].stage : null;
  const report = {
    status,
    channel: manifest ? manifest.channel : (script ? script.channel : null),
    format,
    render: path.basename(renderPath),
    uploadBlocked: status === 'FAIL',
    failedStage,
    reasons,
    checks,
    metrics: {
      width: video.width, height: video.height, fps: video.fps,
      duration: Number(media.duration.toFixed(2)),
      expectedDuration,
      sizeBytes: media.size,
      audioLevels,
      frames,
    },
    generatedAt: new Date().toISOString(),
  };
  ensureDir(jobDir);
  writeJson(path.join(jobDir, '05_critic_report.json'), report);
  console.log(`[critic] checks: ${checks.filter((c) => c.pass).length}/${checks.length} passed`);
  if (status === 'PASS') {
    console.log(`[critic] PASS ${path.basename(renderPath)} (${media.duration.toFixed(2)}s, ${video.width}x${video.height}, mean ${audioLevels.meanDb} dB)`);
  } else {
    console.error(`[critic] FAIL - fix stage: ${failedStage}`);
    reasons.forEach((r) => console.error(`  - [${r.stage}] ${r.check}: ${r.reason}`));
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(`critic failed: ${err.message}`);
  process.exitCode = 1;
});
