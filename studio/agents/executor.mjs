#!/usr/bin/env node
/**
 * Stage 3 - Executor / Renderer.
 *
 * Shot-by-shot render:
 *   1. Each shot is rendered with scripts/render-animated.mjs (1080x1920, -threads 2 -preset veryfast, silent) from a one-scene master spec.
 *   2. FFmpeg applies camera transforms (shotType + cameraMove), cut effects, and character rig overlays (expression + mouth flap from dialogue timing).
 *   3. Shots are concatenated and muxed with audio.m4a into 04_render.mp4.
 *   4. Temp frames/shot work files are removed (use --keep-work to inspect).
 *
 * Usage: node studio/agents/executor.mjs --job <job_dir> [--keep-work]
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { buildCharacterSvg, expressionForEmotion, getCharacter } from '../cast-svg.mjs';
import { runFfmpeg, ensureDir, readJson, writeJson, probeMedia } from '../media.mjs';

const STUDIO_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ROOT = path.resolve(STUDIO_DIR, '..');

function parseArgs(argv) {
  const out = { job: process.env.STUDIO_JOB_DIR || null, keepWork: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--job') out.job = argv[++i];
    else if (a === '--keep-work') out.keepWork = true;
    else if (a === '--help' || a === '-h') out.help = true;
    else throw new Error(`Unknown argument: ${a}`);
  }
  return out;
}

function runNode(args, label) {
  const r = spawnSync(process.execPath, args, { cwd: ROOT, stdio: 'inherit', timeout: 900000 });
  if (r.error) throw new Error(`${label} failed to start: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`${label} failed (exit ${r.status})`);
}

// ---------------------------------------------------------------------------
// Character PNGs (transparent)
// ---------------------------------------------------------------------------

async function renderCastPngs({ channel, shots, script, castDir }) {
  const needed = new Map();
  for (const shot of shots) {
    for (const cast of shot.characters || []) {
      const char = getCharacter(channel, cast.id);
      if (!char) continue;
      const exprs = new Set([cast.expression || 'neutral']);
      for (const line of script.lines.filter((l) => l.shotId === shot.id && l.speaker === cast.id)) {
        exprs.add(expressionForEmotion(line.emotion));
      }
      for (const expr of exprs) {
        for (const open of [false, true]) {
          needed.set(`${cast.id}|${expr}|${open ? 'open' : 'closed'}`, { id: cast.id, expr, open });
        }
      }
    }
  }
  if (needed.size === 0) return;
  ensureDir(castDir);
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 360, height: 520 }, deviceScaleFactor: 1 });
  try {
    for (const item of needed.values()) {
      const svg = buildCharacterSvg(channel, item.id, item.expr, item.open);
      const html = `<!doctype html><html><body style="margin:0;background:transparent;width:360px;height:520px;overflow:hidden">${svg}</body></html>`;
      await page.setContent(html, { waitUntil: 'load' });
      const png = path.join(castDir, `cast_${item.id}_${item.expr}_${item.open ? 'open' : 'closed'}.png`);
      await page.screenshot({ path: png, type: 'png', omitBackground: true });
    }
  } finally {
    await browser.close();
  }
}

// ---------------------------------------------------------------------------
// Shot compositing
// ---------------------------------------------------------------------------

function cameraFilters(shot, duration, W, H) {
  const frames = Math.max(1, Math.round(duration * 30));
  const baseZoom = {
    wide: 1.0, medium: 1.06, closeup: 1.16, over_shoulder: 1.08, split_screen: 1.0, dutch_tilt: 1.2,
  }[shot.shotType] || 1.0;
  const ramp = `min(in/${frames},1)`;
  let zoom = `${baseZoom.toFixed(3)}`;
  let x = 'iw/2-(iw/zoom/2)';
  let y = 'ih/2-(ih/zoom/2)';
  const move = shot.cameraMove || 'static';
  if (move === 'slow_zoom_in') zoom = `(${baseZoom.toFixed(3)})*(1+0.20*${ramp})`;
  else if (move === 'slow_zoom_out') zoom = `(${baseZoom.toFixed(3)})*(1.20-0.20*${ramp})`;
  else if (move === 'pan_left') {
    zoom = `${Math.max(1.12, baseZoom).toFixed(3)}`;
    x = `(iw-iw/zoom)*(1-${ramp})`;
  } else if (move === 'pan_right') {
    zoom = `${Math.max(1.12, baseZoom).toFixed(3)}`;
    x = `(iw-iw/zoom)*${ramp}`;
  } else if (move === 'shake') {
    zoom = `${Math.max(1.1, baseZoom).toFixed(3)}`;
    x = `iw/2-(iw/zoom/2)+36*sin(in*1.9)`;
    y = `ih/2-(ih/zoom/2)+28*sin(in*2.3+1)`;
  }
  if (shot.shotType === 'over_shoulder') x = `(iw-iw/zoom)*0.82`;
  if (shot.cutType === 'zoom_cut') zoom = `(${zoom})+0.22*max(0,1-in/6)`;
  if (shot.cutType === 'whip_pan') x = `min(iw-iw/zoom,(${x})+700*max(0,1-in/7))`;

  const upW = W * 2, upH = H * 2;
  const chain = [
    `[0:v]scale=${upW}:${upH}:flags=lanczos,setsar=1`,
    `zoompan=z='${zoom}':x='${x}':y='${y}':d=1:s=${W}x${H}:fps=30`,
  ];
  if (shot.shotType === 'dutch_tilt') {
    chain.push(`scale=${Math.round(W * 1.12)}:${Math.round(H * 1.12)}`);
    chain.push(`rotate=0.065:ow=iw:oh=ih:fillcolor=black`);
    chain.push(`crop=${W}:${H}:(in_w-${W})/2:(in_h-${H})/2`);
  }
  if (shot.cutType === 'flash') chain.push('fade=t=in:st=0:d=0.15:color=white');
  chain.push('format=yuv420p');
  return chain.join(',');
}

function shotCharPositions(shot, W, H) {
  const fmt = W === 1080 ? 'short' : 'long';
  const cw = 340, ch = Math.round(cw * 520 / 360);
  const y = fmt === 'short' ? 700 : (H - ch - 90);
  const positions = [];
  for (const cast of shot.characters || []) {
    const x = cast.side === 'right' ? W - cw - 30 : cast.side === 'center' ? Math.round((W - cw) / 2) : 30;
    positions.push({ cast, x, y, cw, ch });
  }
  return positions;
}

function composeShot({ rawPath, outPath, shot, shotStart, scriptLines, channel, W, H, castDir, duration }) {
  const inputs = ['-i', rawPath];
  const filters = [cameraFilters(shot, duration, W, H) + '[cam]'];
  let current = 'cam';
  let inputIdx = 1;
  let ovNo = 0;

  for (const pos of shotCharPositions(shot, W, H)) {
    const cast = pos.cast;
    const closedPng = path.join(castDir, `cast_${cast.id}_${cast.expression || 'neutral'}_closed.png`);
    if (!fs.existsSync(closedPng)) continue;
    inputs.push('-i', closedPng);
    filters.push(`[${inputIdx}:v]scale=${pos.cw}:${pos.ch}[c${ovNo}]`);
    filters.push(`[${current}][c${ovNo}]overlay=x=${pos.x}:y=${pos.y}:format=auto[ov${ovNo}]`);
    current = `ov${ovNo}`;
    inputIdx++;
    ovNo++;

    const spoken = scriptLines.filter((l) => l.speaker === cast.id && Number.isFinite(Number(l.start)) && Number.isFinite(Number(l.end)));
    for (const line of spoken) {
      const expr = expressionForEmotion(line.emotion);
      const openPng = path.join(castDir, `cast_${cast.id}_${expr}_open.png`);
      if (!fs.existsSync(openPng)) continue;
      const a = Math.max(0, Number((Number(line.start) - shotStart).toFixed(3)));
      const b = Math.min(duration, Number((Number(line.end) - shotStart).toFixed(3)));
      if (!(b > a)) continue;
      // Use the expression face for this line only while the line is spoken.
      const closedExprPng = path.join(castDir, `cast_${cast.id}_${expr}_closed.png`);
      if (fs.existsSync(closedExprPng)) {
        inputs.push('-i', closedExprPng);
        filters.push(`[${inputIdx}:v]scale=${pos.cw}:${pos.ch}[e${ovNo}]`);
        filters.push(`[${current}][e${ovNo}]overlay=x=${pos.x}:y=${pos.y}:enable='between(t,${a},${b})':format=auto[ex${ovNo}]`);
        current = `ex${ovNo}`;
        inputIdx++;
      }
      inputs.push('-i', openPng);
      filters.push(`[${inputIdx}:v]scale=${pos.cw}:${pos.ch}[m${ovNo}]`);
      filters.push(`[${current}][m${ovNo}]overlay=x=${pos.x}:y=${pos.y}:enable='gt(between(t,${a},${b}),0)*lt(mod(t*10,1),0.55)':format=auto[ov${ovNo}]`);
      current = `ov${ovNo}`;
      inputIdx++;
      ovNo++;
    }
  }

  filters.push(`[${current}]fps=30,format=yuv420p[vout]`);
  runFfmpeg([
    '-y', ...inputs,
    '-filter_complex', filters.join(';'),
    '-map', '[vout]', '-an',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-threads', '2', '-pix_fmt', 'yuv420p',
    '-r', '30', '-t', String(duration), '-movflags', '+faststart', outPath,
  ], `compose shot ${shot.id}`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) { console.log('Usage: node studio/agents/executor.mjs --job <job_dir>'); return; }
  if (!opts.job) throw new Error('Missing --job <job_dir>.');
  const jobDir = path.resolve(opts.job);
  const script = readJson(path.join(jobDir, '01_script.json'));
  const shotlist = readJson(path.join(jobDir, '02_shotlist.json'));
  const manifest = readJson(path.join(jobDir, '03_audio_manifest.json'));
  const channel = shotlist.channel || script.channel;
  const format = shotlist.format || script.format || 'short';
  const W = format === 'long' ? 1920 : 1080;
  const H = format === 'long' ? 1080 : 1920;
  const shots = shotlist.shots || [];
  if (shots.length === 0) throw new Error('02_shotlist.json has no shots.');
  const audioPath = path.join(jobDir, 'audio.m4a');
  if (!fs.existsSync(audioPath)) throw new Error(`Missing audio file: ${audioPath}`);

  const workDir = ensureDir(path.join(jobDir, 'work'));
  const castDir = ensureDir(path.join(workDir, 'cast'));
  const shotDir = ensureDir(path.join(workDir, 'shots'));
  const specDir = ensureDir(path.join(workDir, 'specs'));

  console.log('=== Stage 3: Executor / Renderer ===');
  console.log(`Channel: ${channel}  Format: ${format} (${W}x${H})  Shots: ${shots.length}`);

  console.log('[executor] Rendering character rigs...');
  await renderCastPngs({ channel, shots, script, castDir });

  const shotFiles = [];
  for (let i = 0; i < shots.length; i++) {
    const shot = shots[i];
    const shotInfo = manifest.shots.find((s) => s.id === shot.id) || { start: 0 };
    const lines = (script.lines || []).filter((l) => l.shotId === shot.id);
    // Timed lines from the audio manifest drive mouth animation and expression switching.
    const timedLines = (manifest.lines || []).filter((l) => l.shotId === shot.id);
    const startedAt = Date.now();
    console.log(`[executor] [${i + 1}/${shots.length}] ${shot.id} "${shot.onScreenText && shot.onScreenText.title}" (${shot.templateType}, ${shot.shotType}/${shot.cameraMove}/${shot.cutType}, ${shot.duration}s)`);

    const master = {
      channel,
      format,
      title: script.title || (shot.onScreenText && shot.onScreenText.title) || 'Studio video',
      theme: shotlist.theme,
      scenes: [{
        id: shot.id,
        duration: shot.duration,
        templateType: shot.templateType,
        onScreenText: shot.onScreenText,
        narrationSegments: lines.map((l) => ({ text: l.text, rate: 0, pitch: 0, pauseMs: l.pauseMs || 0 })),
      }],
    };
    const specPath = path.join(specDir, `${shot.id}.json`);
    writeJson(specPath, master);

    const rawPath = path.join(shotDir, `raw_${String(i + 1).padStart(2, '0')}.mp4`);
    runNode([
      path.join(ROOT, 'scripts', 'render-animated.mjs'),
      '--channel', channel, '--format', format,
      '--spec', specPath, '--mute', '--out', rawPath,
    ], `shot ${shot.id} render`);

    const composedPath = path.join(shotDir, `shot_${String(i + 1).padStart(2, '0')}.mp4`);
    composeShot({
      rawPath, outPath: composedPath, shot, shotStart: shotInfo.start,
      scriptLines: timedLines, channel, W, H, castDir, duration: shot.duration,
    });
    const info = probeMedia(composedPath);
    if (info.video.width !== W || info.video.height !== H) {
      throw new Error(`Shot ${shot.id} resolution mismatch: ${info.video.width}x${info.video.height}`);
    }
    shotFiles.push(composedPath);
    fs.rmSync(rawPath, { force: true });
    console.log(`[executor]      done in ${((Date.now() - startedAt) / 1000).toFixed(1)}s`);
  }

  const listPath = path.join(workDir, 'concat.txt');
  fs.writeFileSync(listPath, shotFiles.map((f) => `file '${f.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n') + '\n');

  const videoOnly = path.join(workDir, 'video_concat.mp4');
  runFfmpeg(['-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-c', 'copy', videoOnly], 'concat shots');

  const outPath = path.join(jobDir, '04_render.mp4');
  const total = Number(manifest.totalDuration);
  runFfmpeg([
    '-y', '-i', videoOnly, '-i', audioPath,
    '-map', '0:v:0', '-map', '1:a:0',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '44100',
    '-t', String(total), '-movflags', '+faststart', outPath,
  ], 'final mux');

  const final = probeMedia(outPath);
  if (!final.video || !final.audio) throw new Error('Final render is missing a video or audio stream.');
  console.log(`[executor] OK ${path.relative(process.cwd(), outPath)} -> ${final.video.width}x${final.video.height}, ${final.duration.toFixed(2)}s, ${(final.size / 1024 / 1024).toFixed(2)} MB`);

  if (!opts.keepWork) {
    fs.rmSync(workDir, { recursive: true, force: true });
  } else {
    console.log(`[executor] kept work dir: ${workDir}`);
  }
}

main().catch((err) => {
  console.error(`executor failed: ${err.message}`);
  process.exitCode = 1;
});
