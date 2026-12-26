#!/usr/bin/env node
/**
 * Expressive voice + SFX + ducked BGM mixer.
 *
 * Reads a master scene spec (from scripts/generate-script.mjs), synthesizes
 * every narrationSegment with edge-tts using its own rate/pitch/pauseMs,
 * generates lightweight local SFX WAVs with FFmpeg (once, into assets/sfx/),
 * and mixes everything into one normalized AAC file locked to the exact scene
 * durations in the spec.
 *
 * Usage:
 *   node scripts/build-audio.mjs --spec tmp/specs/nexusnode_20261226.json
 *   node scripts/build-audio.mjs --spec tmp/specs/nexusnode_20261226.json --out tmp/audio_nexusnode.m4a
 *
 * Options:
 *   --spec <json>      required master spec
 *   --out <m4a>        default tmp/audio_<channel>_<format>.m4a
 *   --voice <name>     edge-tts voice override
 *   --bgm <file>       background music override
 *   --no-bgm           disable background music
 *   --help
 *
 * Env: EDGE_TTS_BIN, EDGE_TTS_VOICE, PIPER_MODEL, PIPER_BIN, FFMPEG_BIN,
 *      ROBLOX_POOL_DIR, BGM_PATH
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolveBgm } from '../studio/bgm.mjs';
import { assertNarrationAudible, measureVolume } from '../studio/media.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SFX_DIR = path.join(ROOT, 'assets', 'sfx');
const POOL_DIR = process.env.ROBLOX_POOL_DIR || 'D:/roblox-pool';
const FFMPEG = process.env.FFMPEG_BIN || 'ffmpeg';
const FFPROBE = FFMPEG.replace(/ffmpeg(\.exe)?$/i, 'ffprobe$1');

const SFX_NAMES = ['whoosh', 'pop', 'ding', 'riser', 'click', 'boing'];

const CHANNEL_VOICES = {
  nexusnode: 'en-US-GuyNeural',
  academic_biohacker: 'en-US-AriaNeural',
  natkhat_toons: 'en-IN-NeerjaNeural',
  clipnest7876: 'en-US-AnaNeural',
};

function parseArgs(argv) {
  const out = {
    spec: null, out: null, voice: null, bgm: null, noBgm: false, help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => argv[++i];
    if (arg === '--spec' || arg === '-s') out.spec = next();
    else if (arg === '--out' || arg === '-o') out.out = next();
    else if (arg === '--voice') out.voice = next();
    else if (arg === '--bgm') out.bgm = next();
    else if (arg === '--no-bgm') out.noBgm = true;
    else if (arg === '--help' || arg === '-h') out.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return out;
}

function usage() {
  console.log('Usage: node scripts/build-audio.mjs --spec <master-spec.json> [options]');
  console.log('Options: --out <m4a> --voice <edge-tts voice> --bgm <file> --no-bgm');
}

function log(msg) { console.log(msg); }

function runFfmpeg(args, label) {
  const r = spawnSync(FFMPEG, args, { encoding: 'utf8', timeout: 180000 });
  if (r.error) throw new Error(`${label || 'ffmpeg'} failed to start: ${r.error.message}`);
  if (r.status !== 0) {
    throw new Error(`${label || 'ffmpeg'} failed (exit ${r.status}):\n${(r.stderr || '').slice(-2500)}`);
  }
  return r;
}

function probeDuration(filePath) {
  const r = spawnSync(FFPROBE, [
    '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', filePath,
  ], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffprobe failed for ${filePath}: ${(r.stderr || '').slice(-500)}`);
  const d = Number(String(r.stdout || '').trim());
  if (!Number.isFinite(d) || d <= 0) throw new Error(`Could not read audio duration for ${filePath}`);
  return d;
}

// ---------------------------------------------------------------------------
// SFX (generated locally with FFmpeg, no downloads)
// ---------------------------------------------------------------------------

function ensureSfx() {
  fs.mkdirSync(SFX_DIR, { recursive: true });
  const defs = {
    whoosh: {
      src: 'anoisesrc=d=0.45:c=pink:r=44100:a=0.8',
      af: 'highpass=f=450,lowpass=f=3200,afade=t=in:st=0:d=0.16,afade=t=out:st=0.24:d=0.2,volume=1.1',
    },
    pop: {
      src: 'aevalsrc=0.8*sin(2*PI*520*t)*exp(-24*t):d=0.18:s=44100',
      af: 'afade=t=out:st=0.08:d=0.08',
    },
    ding: {
      src: 'aevalsrc=(0.5*sin(2*PI*1318.5*t)+0.25*sin(2*PI*2637*t))*exp(-6*t):d=0.85:s=44100',
      af: 'afade=t=out:st=0.5:d=0.3',
    },
    riser: {
      src: 'aevalsrc=0.35*sin(2*PI*(160+700*t)*t)*(t/1.1):d=1.1:s=44100',
      af: 'afade=t=in:st=0:d=0.08,afade=t=out:st=0.9:d=0.2',
    },
    click: {
      src: 'aevalsrc=0.7*sin(2*PI*2200*t)*exp(-90*t):d=0.07:s=44100',
      af: 'afade=t=out:st=0.02:d=0.05',
    },
    boing: {
      src: 'aevalsrc=0.75*sin(2*PI*(560-320*t)*t)*exp(-3.6*t):d=0.42:s=44100',
      af: 'afade=t=in:st=0:d=0.01,afade=t=out:st=0.28:d=0.14',
    },
  };
  const missing = [];
  for (const name of SFX_NAMES) {
    const outPath = path.join(SFX_DIR, `${name}.wav`);
    if (fs.existsSync(outPath) && fs.statSync(outPath).size > 500) continue;
    const def = defs[name];
    runFfmpeg([
      '-y', '-f', 'lavfi', '-i', def.src,
      '-af', def.af, '-ac', '2', '-ar', '44100', '-c:a', 'pcm_s16le', outPath,
    ], `sfx ${name}`);
    if (!fs.existsSync(outPath) || fs.statSync(outPath).size <= 500) {
      throw new Error(`Failed to generate SFX file: ${outPath}`);
    }
    missing.push(name);
  }
  if (missing.length) log(`SFX:      generated ${missing.join(', ')} in assets/sfx/`);
  return Object.fromEntries(SFX_NAMES.map((n) => [n, path.join(SFX_DIR, `${n}.wav`)]));
}

// ---------------------------------------------------------------------------
// TTS
// ---------------------------------------------------------------------------

function findPiperModel() {
  if (process.env.PIPER_MODEL && fs.existsSync(process.env.PIPER_MODEL)) return process.env.PIPER_MODEL;
  const dirs = [path.join(ROOT, 'assets', 'voices'), path.join(ROOT, 'assets', 'piper'), path.join(ROOT, 'assets', 'sfx', '..')];
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    try {
      const hit = fs.readdirSync(dir).find((f) => f.toLowerCase().endsWith('.onnx'));
      if (hit) return path.join(dir, hit);
    } catch { /* ignore */ }
  }
  return null;
}

function synthEdgeTts({ text, rate, pitch, outPath, tmpDir, voice }) {
  const textPath = path.join(tmpDir, `${path.basename(outPath, '.mp3')}.txt`);
  fs.writeFileSync(textPath, text, 'utf8');
  const rateStr = `${rate >= 0 ? '+' : ''}${Math.round(rate)}%`;
  const pitchStr = `${pitch >= 0 ? '+' : ''}${Math.round(pitch)}Hz`;
  const baseArgs = ['-f', textPath, '-v', voice, `--rate=${rateStr}`, `--pitch=${pitchStr}`, '--write-media', outPath, '--no-progress'];
  const bin = process.env.EDGE_TTS_BIN || 'edge-tts';
  const attempts = [
    [bin, baseArgs],
    ['edge-tts.exe', baseArgs],
  ];
  let lastError = '';
  for (const [cmd, args] of attempts) {
    const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 60000 });
    if (!r.error && r.status === 0 && fs.existsSync(outPath) && fs.statSync(outPath).size > 500) {
      return 'edge-tts';
    }
    lastError = r.error ? r.error.message : `exit ${r.status}: ${(r.stderr || '').slice(-400)}`;
  }
  throw new Error(lastError || 'edge-tts produced no audio');
}

function synthPiper({ text, rate, outPath, tmpDir }) {
  const model = findPiperModel();
  if (!model) {
    throw new Error('Piper model not found. Set PIPER_MODEL to a .onnx voice model file.');
  }
  const bin = process.env.PIPER_BIN || 'piper';
  const textPath = path.join(tmpDir, `${path.basename(outPath, '.mp3')}.txt`);
  fs.writeFileSync(textPath, text, 'utf8');
  const lengthScale = Math.max(0.55, Math.min(1.8, 1 / (1 + rate / 100)));
  const wavPath = outPath.replace(/\.mp3$/i, '.wav');
  const r = spawnSync(bin, ['-m', model, '-i', textPath, '-f', wavPath, '--length_scale', String(lengthScale.toFixed(3))], {
    encoding: 'utf8', timeout: 60000,
  });
  if (r.error || r.status !== 0 || !fs.existsSync(wavPath) || fs.statSync(wavPath).size <= 500) {
    throw new Error(`Piper TTS failed: ${r.error ? r.error.message : (r.stderr || '').slice(-400)}`);
  }
  return wavPath;
}

function synthesizeSegment({ text, rate, pitch, outPath, tmpDir, voice, label }) {
  let lastError = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      synthEdgeTts({ text, rate, pitch, outPath, tmpDir, voice });
      // Fail loudly if edge-tts produced missing, empty, or silent audio.
      assertNarrationAudible(outPath, `TTS ${label || text.slice(0, 30)}`);
      return outPath;
    } catch (err) {
      lastError = err;
    }
  }
  try {
    log(`      edge-tts failed (${String(lastError.message).slice(0, 140)}); trying Piper fallback...`);
    const wav = synthPiper({ text, rate, outPath, tmpDir });
    assertNarrationAudible(wav, `TTS ${label || text.slice(0, 30)} (piper)`);
    return wav;
  } catch (piperError) {
    throw new Error(
      `TTS failed for "${text.slice(0, 60)}...". edge-tts: ${String(lastError.message).slice(0, 250)}. ` +
      `Piper: ${piperError.message}`
    );
  }
}

// ---------------------------------------------------------------------------
// Mix
// ---------------------------------------------------------------------------

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) { usage(); return; }
  if (!opts.spec) throw new Error('Missing --spec <master-spec.json>.');
  if (!fs.existsSync(opts.spec)) throw new Error(`Spec file not found: ${opts.spec}`);

  let spec;
  try {
    spec = JSON.parse(fs.readFileSync(opts.spec, 'utf8'));
  } catch (error) {
    throw new Error(`Could not parse spec ${opts.spec}: ${error.message}`);
  }
  if (!Array.isArray(spec.scenes) || spec.scenes.length === 0) throw new Error('Spec has no scenes[].');

  const channel = String(spec.channel || 'nexusnode').toLowerCase();
  const format = String(spec.format || 'short').toLowerCase();
  const voice = opts.voice || process.env.EDGE_TTS_VOICE || CHANNEL_VOICES[channel] || 'en-US-GuyNeural';

  let totalDuration = 0;
  for (let i = 0; i < spec.scenes.length; i++) {
    const sc = spec.scenes[i];
    const d = Number(sc.duration);
    if (!Number.isFinite(d) || d <= 0) throw new Error(`Scene ${sc.id || i + 1} has invalid duration.`);
    if (!Array.isArray(sc.narrationSegments) || sc.narrationSegments.length === 0) {
      throw new Error(`Scene ${sc.id || i + 1} has no narrationSegments. Refusing to build silent audio.`);
    }
    for (const seg of sc.narrationSegments) {
      if (!seg || !String(seg.text || '').trim()) throw new Error(`Scene ${sc.id || i + 1} has an empty narration segment.`);
    }
    totalDuration += d;
  }
  totalDuration = Number(totalDuration.toFixed(3));

  // BGM policy: bgm.mp3 is used ONLY for theme=heroic; other themes use the channel track.
  const bgmInfo = opts.noBgm ? { path: null, title: '', artist: '' } : (() => {
    if (opts.bgm) return resolveBgm({ channel, theme: spec.theme, explicit: opts.bgm });
    if (process.env.BGM_PATH && fs.existsSync(process.env.BGM_PATH)) {
      return { ...resolveBgm({ channel, theme: spec.theme }), path: path.resolve(process.env.BGM_PATH) };
    }
    return resolveBgm({ channel, theme: spec.theme });
  })();
  const bgmPath = bgmInfo.path;

  const sfxFiles = ensureSfx();

  log('=== build-audio ===');
  log(`Spec:     ${opts.spec} ("${spec.title || 'untitled'}", ${spec.scenes.length} scenes, ${totalDuration}s)`);
  log(`Voice:    ${voice} (edge-tts${findPiperModel() ? ', Piper fallback ready' : ''})`);
  log(`BGM:      ${bgmPath ? `${path.basename(bgmPath)} [theme=${bgmInfo.theme}${bgmInfo.title ? `, ${bgmInfo.title}` : ''}] (ducked ~22 dB under voice)` : `none (theme=${bgmInfo.theme})`}`);

  const jobId = `${channel}_${format}_${Date.now()}`;
  const jobDir = path.join(ROOT, 'tmp', `audio_job_${jobId}`);
  fs.mkdirSync(jobDir, { recursive: true });
  const outPath = path.resolve(opts.out || path.join('tmp', `audio_${channel}_${format}.m4a`));
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const segments = [];
  const sfxHits = [];
  const timelineScenes = [];
  let globalSegIndex = 0;

  try {
    // 1) Synthesize every narration segment with its own rate/pitch.
    let sceneStart = 0;
    for (const sc of spec.scenes) {
      const sceneDuration = Number(sc.duration);
      const sceneEnd = sceneStart + sceneDuration;
      timelineScenes.push({ id: sc.id, templateType: sc.templateType, start: Number(sceneStart.toFixed(3)), duration: sceneDuration });

      const leadIn = Math.min(0.15, Math.max(0.05, sceneDuration * 0.04));
      const tailPad = 0.06;
      const naturalTotal = sc.narrationSegments.reduce((sum, seg, idx) => {
        const pause = idx < sc.narrationSegments.length - 1 ? Math.max(0, Number(seg.pauseMs) || 0) / 1000 : 0;
        return sum + pause;
      }, 0);

      // Synthesize segments for this scene first so we can fit them in the scene window.
      const sceneSegs = [];
      for (const seg of sc.narrationSegments) {
        globalSegIndex++;
        const mp3Path = path.join(jobDir, `seg_${String(globalSegIndex).padStart(3, '0')}.mp3`);
        const actualPath = synthesizeSegment({
          text: seg.text,
          rate: Number(seg.rate) || 0,
          pitch: Number(seg.pitch) || 0,
          outPath: mp3Path,
          tmpDir: jobDir,
          voice,
          label: `scene ${sc.id || ''} segment ${globalSegIndex}`,
        });
        const dur = probeDuration(actualPath);
        sceneSegs.push({
          file: actualPath,
          rawDuration: dur,
          text: seg.text,
          rate: Number(seg.rate) || 0,
          pitch: Number(seg.pitch) || 0,
          pauseMs: Math.max(0, Number(seg.pauseMs) || 0),
        });
      }

      const rawSpeech = sceneSegs.reduce((sum, s) => sum + s.rawDuration, 0) + naturalTotal;
      const available = Math.max(0.4, sceneDuration - leadIn - tailPad);
      const atempo = rawSpeech > available ? Math.min(2.0, rawSpeech / available) : 1.0;
      if (rawSpeech > available * 1.02) {
        log(`      scene ${sc.id || ''}: narration ${rawSpeech.toFixed(2)}s > ${available.toFixed(2)}s, tempo x${atempo.toFixed(2)} to stay locked`);
      }

      let cursor = sceneStart + leadIn;
      for (let j = 0; j < sceneSegs.length; j++) {
        const s = sceneSegs[j];
        const scaledDur = s.rawDuration / atempo;
        const maxDur = Math.max(0.1, Math.min(scaledDur, sceneEnd - 0.03 - cursor));
        if (maxDur < scaledDur - 0.05) {
          log(`      warning: segment trimmed in scene ${sc.id || ''} to stay inside ${sceneDuration}s`);
        }
        segments.push({
          file: s.file,
          start: Number(cursor.toFixed(3)),
          duration: Number(maxDur.toFixed(3)),
          atempo,
          text: s.text,
          rate: s.rate,
          pitch: s.pitch,
        });
        timelineScenes[timelineScenes.length - 1].segments = timelineScenes[timelineScenes.length - 1].segments || [];
        timelineScenes[timelineScenes.length - 1].segments.push({
          start: Number(cursor.toFixed(3)),
          duration: Number(maxDur.toFixed(3)),
          text: s.text,
        });
        cursor += scaledDur + (j < sceneSegs.length - 1 ? s.pauseMs / 1000 : 0);
      }

      // 2) Collect timestamped SFX cues inside this scene.
      let cues = sc.sfxCue;
      if (typeof cues === 'string') cues = [{ cue: cues, atSec: 0.15 }];
      if (cues && !Array.isArray(cues)) cues = [cues];
      for (const item of codesSafe(cues)) {
        let cue = '';
        let atSec = 0.15;
        if (typeof item === 'string') cue = item.toLowerCase();
        else if (item && typeof item === 'object') {
          cue = String(item.cue || '').toLowerCase();
          atSec = Number(item.atSec != null ? item.atSec : item.at) || 0;
        }
        if (!sfxFiles[cue]) continue;
        const t = sceneStart + Math.max(0, Math.min(sceneDuration - 0.05, atSec));
        sfxHits.push({ cue, at: Number(t.toFixed(3)), file: sfxFiles[cue] });
      }

      sceneStart = sceneEnd;
    }

    log(`Segments: ${segments.length} synthesized, ${sfxHits.length} SFX hits`);

    // 3) Build the FFmpeg mix graph: voice + SFX + sidechain-ducked BGM -> loudnorm.
    const inputs = [];
    const parts = [];
    const voiceLabels = [];

    segments.forEach((s, i) => {
      inputs.push('-i', s.file);
      const ms = Math.round(s.start * 1000);
      let chain = `[${i}:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo`;
      if (s.atempo > 1.005) chain += `,atempo=${s.atempo.toFixed(3)}`;
      chain += `,atrim=0:${s.duration.toFixed(3)},asetpts=PTS-STARTPTS,adelay=${ms}|${ms}[v${i}]`;
      parts.push(chain);
      voiceLabels.push(`[v${i}]`);
    });

    let voiceSource;
    if (voiceLabels.length > 0) {
      parts.push(`${voiceLabels.join('')}amix=inputs=${voiceLabels.length}:normalize=0:duration=longest[voice]`);
      voiceSource = '[voice]';
    } else {
      parts.push(`anullsrc=r=44100:cl=stereo,atrim=0:${totalDuration}[voice]`);
      voiceSource = '[voice]';
    }

    const sfxLabels = [];
    sfxHits.forEach((hit, k) => {
      const idx = segments.length + k;
      inputs.push('-i', hit.file);
      const ms = Math.round(hit.at * 1000);
      const gain = hit.cue === 'riser' ? 0.55 : 0.8;
      parts.push(`[${idx}:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${gain},adelay=${ms}|${ms}[s${k}]`);
      sfxLabels.push(`[s${k}]`);
    });
    if (sfxLabels.length > 0) {
      parts.push(`${sfxLabels.join('')}amix=inputs=${sfxLabels.length}:normalize=0:duration=longest[sfx]`);
    } else {
      parts.push(`anullsrc=r=44100:cl=stereo,atrim=0:${totalDuration}[sfx]`);
    }

    // Voice stays split: one copy for the mix, one for the narration loudness gate.
    parts.push('[voice]asplit=2[voiceMix][voiceCheck]');
    const speechExpr = segments.map((s) => `between(t,${s.start.toFixed(3)},${(s.start + s.duration).toFixed(3)})`).join('+');
    if (bgmPath) {
      const bgmIdx = segments.length + sfxHits.length;
      inputs.push('-stream_loop', '-1', '-i', bgmPath);
      parts.push(
        `[${bgmIdx}:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,atrim=0:${totalDuration},` +
        `volume='if(gt(${speechExpr},0),0.022,0.26)':eval=frame[bgmduck]`
      );
      parts.push(
        `[voiceMix][sfx][bgmduck]amix=inputs=3:normalize=0:duration=longest,apad=whole_dur=${totalDuration},atrim=0:${totalDuration},` +
        `loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100[aout]`
      );
    } else {
      parts.push(
        `[voiceMix][sfx]amix=inputs=2:normalize=0:duration=longest,apad=whole_dur=${totalDuration},atrim=0:${totalDuration},` +
        `loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100[aout]`
      );
    }
    parts.push(`[voiceCheck]apad=whole_dur=${totalDuration},atrim=0:${totalDuration}[vcheck]`);

    const voiceCheckPath = path.join(jobDir, 'voicecheck.wav');
    log('Mixing voice + SFX + BGM with loudnorm...');
    runFfmpeg([
      '-y', ...inputs,
      '-filter_complex', parts.join(';'),
      '-map', '[aout]',
      '-c:a', 'aac', '-b:a', '192k', '-ar', '44100',
      '-t', String(totalDuration), '-movflags', '+faststart',
      outPath,
      '-map', '[vcheck]', '-c:a', 'pcm_s16le', '-ar', '44100', '-t', String(totalDuration), voiceCheckPath,
    ], 'audio mix');

    if (!fs.existsSync(outPath) || fs.statSync(outPath).size < 2000) {
      throw new Error(`Audio output missing or too small: ${outPath}`);
    }
    const finalDuration = probeDuration(outPath);
    if (Math.abs(finalDuration - totalDuration) > 0.6) {
      throw new Error(`Audio duration mismatch: ${finalDuration.toFixed(2)}s, expected ${totalDuration}s`);
    }
    // Fail loudly unless narration is clearly audible in the voice mix and final audio.
    const voiceLevel = assertNarrationAudible(voiceCheckPath, 'narration voice mix');
    const finalLevel = assertNarrationAudible(outPath, 'final audio mix', { minMeanDb: -45, minMaxDb: -30 });
    log(`Narration: mean ${voiceLevel.meanDb} dB, max ${voiceLevel.maxDb} dB | Final mix: mean ${finalLevel.meanDb} dB, max ${finalLevel.maxDb} dB`);

    const sidecar = outPath.replace(/\.m4a$/i, '_timeline.json');
    fs.writeFileSync(sidecar, JSON.stringify({
      spec: path.relative(ROOT, path.resolve(opts.spec)),
      channel, format, voice, totalDuration, theme: bgmInfo.theme,
      bgm: bgmPath ? path.basename(bgmPath) : null,
      narrationLevels: { meanDb: voiceLevel.meanDb, maxDb: voiceLevel.maxDb },
      audioLevels: { meanDb: finalLevel.meanDb, maxDb: finalLevel.maxDb },
      scenes: timelineScenes,
      segments: segments.map((s) => ({ start: s.start, duration: s.duration, text: s.text, rate: s.rate, pitch: s.pitch })),
      sfx: sfxHits.map((h) => ({ cue: h.cue, at: h.at })),
    }, null, 2) + '\n', 'utf8');

    log(`OK ${path.relative(ROOT, outPath)} -> AAC 44.1kHz, ${finalDuration.toFixed(2)}s, ` +
      `${(fs.statSync(outPath).size / 1024 / 1024).toFixed(2)} MB`);
    log(`Timeline: ${path.relative(ROOT, sidecar)}`);
  } finally {
    fs.rmSync(jobDir, { recursive: true, force: true });
  }
}

function codesSafe(list) {
  return Array.isArray(list) ? list : [];
}

main().catch((err) => {
  console.error(`build-audio failed: ${err.message}`);
  process.exitCode = 1;
});
