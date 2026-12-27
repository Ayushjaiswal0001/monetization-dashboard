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

function charBbox(cast, templateType, format, W) {
  const cw = 340, ch = Math.round(cw * 520 / 360);
  const isShort = format === 'short';
  const railY = isShort ? 500 : 850;
  const isChartData = templateType === 'bars' || templateType === 'diagram';
  let x, y;
  if (cast.side === 'right') {
    x = W - cw - 30;
  } else {
    x = 30;
  }
  if (isChartData) {
    y = isShort ? 1080 : 540;
  } else {
    y = railY;
  }
  return { x, y, w: cw, h: ch };
}

function contentBboxes(shot, format, W) {
  const boxes = [];
  const isShort = format === 'short';
  const bodyTop = isShort ? 420 : 300;
  const bodyBottom = isShort ? 1060 : 780;
  const type = String(shot.templateType || '').toLowerCase();
  const chars = shot.characters || [];
  const hasLeftChar = chars.some(function (c) { return !c.side || c.side === 'left' || c.side === 'center'; });
  const hasRightChar = chars.some(function (c) { return c.side === 'right'; });
  // Account for gutters added when character is active
  let bodyLeft = 70, bodyRight = W - 70;
  if (hasLeftChar) bodyLeft = 380;
  if (hasRightChar) bodyRight = W - 380;
  if (type === 'code') {
    const cw = Math.min(600, bodyRight - bodyLeft);
    const cx = bodyLeft + (bodyRight - bodyLeft - cw) / 2;
    boxes.push({ x: cx, y: bodyTop + 20, w: cw, h: 400, label: 'code-window' });
  } else if (type === 'bars') {
    boxes.push({ x: bodyLeft, y: bodyTop, w: bodyRight - bodyLeft, h: bodyBottom - bodyTop, label: 'bars' });
  } else if (type === 'diagram') {
    boxes.push({ x: bodyLeft, y: bodyTop, w: bodyRight - bodyLeft, h: bodyBottom - bodyTop, label: 'diagram' });
  } else if (type === 'steps') {
    const sw = Math.min(600, bodyRight - bodyLeft);
    const sx = bodyLeft + (bodyRight - bodyLeft - sw) / 2;
    boxes.push({ x: sx, y: bodyTop, w: sw, h: bodyBottom - bodyTop, label: 'steps' });
  } else if (type === 'cards') {
    boxes.push({ x: bodyLeft, y: bodyTop, w: bodyRight - bodyLeft, h: bodyBottom - bodyTop, label: 'cards' });
  }
  return boxes;
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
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
    const report = { status: 'FAIL', channel: null, format: null, style: null, styleReason: null, checks, reasons, failedStage: 'executor', uploadBlocked: true, generatedAt: new Date().toISOString() };
    writeJson(path.join(jobDir, '05_critic_report.json'), report);
    console.error('[critic] FAIL: render missing');
    process.exitCode = 1;
    return;
  }

  const manifest = fs.existsSync(manifestPath) ? readJson(manifestPath) : null;
  const script = fs.existsSync(scriptPath) ? readJson(scriptPath) : null;
  const shotlistPath = path.join(jobDir, '02_shotlist.json');
  const shotlist = fs.existsSync(shotlistPath) ? readJson(shotlistPath) : null;
  const format = (manifest && manifest.format) || (script && script.format) || 'short';
  const expectedWidth = format === 'long' ? 1920 : 1080;
  const expectedHeight = format === 'long' ? 1080 : 1920;
  const expectedDuration = manifest && Number(manifest.totalDuration) ? Number(manifest.totalDuration) : null;
  const style = (shotlist && shotlist.style) || (script && script.style) || null;
  const styleReason = (shotlist && shotlist.styleReason) || (script && script.styleReason) || null;
  console.log(`Style: ${style || 'unknown'}${styleReason ? ` (${styleReason})` : ''}`);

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

  // Bounding-box overlap check: character vs card/bar/code bounds
  if (shotlist && Array.isArray(shotlist.shots)) {
    const W = expectedWidth;
    const fmt = format;
    let overlapFound = false;
    const overlapDetails = [];
    for (const shot of shotlist.shots) {
      const type = String(shot.templateType || '').toLowerCase();
      const boxes = contentBboxes(shot, fmt, W);
      for (const cast of shot.characters || []) {
        const cb = charBbox(cast, type, fmt, W);
        for (const box of boxes) {
          if (rectsOverlap(cb, box)) {
            overlapFound = true;
            overlapDetails.push(`${shot.id}: char ${cast.id} (${cast.side || 'left'}) overlaps ${box.label}`);
          }
        }
      }
    }
    addCheck('no_character_ui_overlap', !overlapFound,
      overlapFound ? overlapDetails.join('; ') : 'No character overlaps card/bar/code bounds', 'executor');
  }

  // Retention engineering gates
  const scriptLines = script && Array.isArray(script.lines) ? script.lines : [];

  // no_fluff_intro: fail if line 1 starts with fluff phrases
  const firstLineText = scriptLines.length > 0 ? String(scriptLines[0].text || '').trim().toLowerCase() : '';
  const fluffStarters = ['hey', 'welcome', 'in this video', 'today we'];
  const isFluff = fluffStarters.some((s) => firstLineText.startsWith(s));
  addCheck('no_fluff_intro', !isFluff,
    isFluff ? `Line 1 starts with fluff: "${firstLineText.slice(0, 50)}"` : `Line 1 OK: "${firstLineText.slice(0, 50)}"`,
    'director');

  // open_loop_present: fail if openLoop missing or resolves before final 30% of lines
  const openLoop = script ? script.openLoop : null;
  const payoffLineRaw = script ? script.payoffLine : null;
  const hasOpenLoop = typeof openLoop === 'string' && openLoop.trim().length > 0;
  let payoffInFinal30 = false;
  if (hasOpenLoop && payoffLineRaw !== null && payoffLineRaw !== undefined) {
    let idx = payoffLineRaw;
    if (typeof idx === 'string') {
      if (/^l\d+$/i.test(idx.trim())) {
        idx = parseInt(idx.trim().slice(1), 10) - 1;
      } else {
        const m = idx.match(/(\d+)/);
        if (m) idx = parseInt(m[1], 10);
      }
    }
    if (typeof idx === 'number' && Number.isFinite(idx)) {
      if (idx > scriptLines.length) idx = idx - 1;
      if (idx >= scriptLines.length) idx = scriptLines.length - 1;
      const minIdx = Math.floor(scriptLines.length * 0.7);
      payoffInFinal30 = idx >= minIdx;
    }
  }
  addCheck('open_loop_present', hasOpenLoop && payoffInFinal30,
    hasOpenLoop
      ? (payoffInFinal30
        ? `openLoop present, payoffLine ${payoffLineRaw} in final 30% of ${scriptLines.length} lines`
        : `openLoop present but payoffLine ${payoffLineRaw} resolves before final 30% of ${scriptLines.length} lines`)
      : 'openLoop missing or empty',
    'director');

  // pacing_interrupts: fail Shorts if any shot runs > 3.5s without a visual/camera transition
  if (format === 'short' && shotlist && Array.isArray(shotlist.shots)) {
    const badShots = [];
    for (const shot of shotlist.shots) {
      const dur = Number(shot.duration) || 0;
      if (dur > 3.5) {
        const hasTransition = (shot.cameraMove && shot.cameraMove !== 'static') ||
          (shot.cutType && shot.cutType !== 'hard_cut') ||
          (shot.sfxCue && shot.sfxCue !== 'none');
        if (!hasTransition) {
          badShots.push(`${shot.id} (${dur}s, no transition)`);
        }
      }
    }
    addCheck('pacing_interrupts', badShots.length === 0,
      badShots.length === 0 ? 'All shots >3.5s have transitions' : `Shots >3.5s without transition: ${badShots.join(', ')}`,
      'director');
  }

  const status = reasons.length === 0 ? 'PASS' : 'FAIL';
  const failedStage = reasons.length ? reasons[0].stage : null;
  const report = {
    status,
    channel: manifest ? manifest.channel : (script ? script.channel : null),
    format,
    style,
    styleReason,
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
