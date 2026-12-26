#!/usr/bin/env node
/**
 * Stage 2 - Voice & SFX Studio.
 *
 * Reads 01_script.json + 02_shotlist.json and:
 *   - synthesizes every line with its speaker's own edge-tts voice (emotion-tuned rate/pitch)
 *   - places lines inside their shot windows with exact pauseMs gaps
 *   - mixes voices (dominant), timestamped SFX, and BGM ducked ~22 dB under speech
 *   - fails loudly if narration is missing, empty, or silent
 *   - writes audio.m4a and 03_audio_manifest.json (exact start/end per line)
 *
 * Usage: node studio/agents/audio.mjs --job <job_dir>
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolveBgm } from '../bgm.mjs';
import {
  FFMPEG, FFPROBE, runFfmpeg, probeDuration, measureVolume, assertNarrationAudible,
  ensureDir, readJson, writeJson,
} from '../media.mjs';

const STUDIO_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ROOT = path.resolve(STUDIO_DIR, '..');
const SFX_DIR = path.join(ROOT, 'assets', 'sfx');
const SFX_NAMES = ['whoosh', 'pop', 'ding', 'riser', 'click', 'boing'];
const EMOTION_SFX_GAIN = { whoosh: 0.8, pop: 0.75, ding: 0.65, riser: 0.5, click: 0.7, boing: 0.75 };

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

function ensureSfx() {
  ensureDir(SFX_DIR);
  const defs = {
    whoosh: {
      src: 'anoisesrc=d=0.45:c=pink:r=44100:a=0.8',
      af: 'highpass=f=450,lowpass=f=3200,afade=t=in:st=0:d=0.16,afade=t=out:st=0.24:d=0.2,volume=1.1',
    },
    pop: { src: 'aevalsrc=0.8*sin(2*PI*520*t)*exp(-24*t):d=0.18:s=44100', af: 'afade=t=out:st=0.08:d=0.08' },
    ding: { src: 'aevalsrc=(0.5*sin(2*PI*1318.5*t)+0.25*sin(2*PI*2637*t))*exp(-6*t):d=0.85:s=44100', af: 'afade=t=out:st=0.5:d=0.3' },
    riser: { src: 'aevalsrc=0.35*sin(2*PI*(160+700*t)*t)*(t/1.1):d=1.1:s=44100', af: 'afade=t=in:st=0:d=0.08,afade=t=out:st=0.9:d=0.2' },
    click: { src: 'aevalsrc=0.7*sin(2*PI*2200*t)*exp(-90*t):d=0.07:s=44100', af: 'afade=t=out:st=0.02:d=0.05' },
    boing: { src: 'aevalsrc=0.75*sin(2*PI*(560-320*t)*t)*exp(-3.6*t):d=0.42:s=44100', af: 'afade=t=in:st=0:d=0.01,afade=t=out:st=0.28:d=0.14' },
  };
  for (const name of SFX_NAMES) {
    const outPath = path.join(SFX_DIR, `${name}.wav`);
    if (fs.existsSync(outPath) && fs.statSync(outPath).size > 500) continue;
    runFfmpeg(['-y', '-f', 'lavfi', '-i', defs[name].src, '-af', defs[name].af, '-ac', '2', '-ar', '44100', '-c:a', 'pcm_s16le', outPath], `sfx ${name}`);
    if (!fs.existsSync(outPath) || fs.statSync(outPath).size <= 500) throw new Error(`Failed to generate SFX: ${outPath}`);
  }
  return Object.fromEntries(SFX_NAMES.map((n) => [n, path.join(SFX_DIR, `${n}.wav`)]));
}

function findPiperModel() {
  if (process.env.PIPER_MODEL && fs.existsSync(process.env.PIPER_MODEL)) return process.env.PIPER_MODEL;
  for (const dir of [path.join(ROOT, 'assets', 'voices'), path.join(ROOT, 'assets', 'piper')]) {
    if (!fs.existsSync(dir)) continue;
    try {
      const hit = fs.readdirSync(dir).find((f) => f.toLowerCase().endsWith('.onnx'));
      if (hit) return path.join(dir, hit);
    } catch { /* ignore */ }
  }
  return null;
}

function synthEdge({ text, voice, rate, pitch, outPath, tmpDir }) {
  const txt = path.join(tmpDir, `${path.basename(outPath, '.mp3')}.txt`);
  fs.writeFileSync(txt, text, 'utf8');
  const rateStr = `${rate >= 0 ? '+' : ''}${Math.round(rate)}%`;
  const pitchStr = `${pitch >= 0 ? '+' : ''}${Math.round(pitch)}Hz`;
  const args = ['-f', txt, '-v', voice, `--rate=${rateStr}`, `--pitch=${pitchStr}`, '--write-media', outPath, '--no-progress'];
  const bin = process.env.EDGE_TTS_BIN || 'edge-tts';
  let last = '';
  for (const cmd of [bin, 'edge-tts.exe']) {
    const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 90000 });
    if (!r.error && r.status === 0 && fs.existsSync(outPath) && fs.statSync(outPath).size > 1200) return outPath;
    last = r.error ? r.error.message : `exit ${r.status}: ${(r.stderr || '').slice(-300)}`;
  }
  throw new Error(last || 'edge-tts produced no audio');
}

function synthPiper({ text, rate, outPath, tmpDir }) {
  const model = findPiperModel();
  if (!model) throw new Error('Piper fallback unavailable (set PIPER_MODEL).');
  const txt = path.join(tmpDir, `${path.basename(outPath, '.mp3')}.txt`);
  fs.writeFileSync(txt, text, 'utf8');
  const lengthScale = Math.max(0.55, Math.min(1.8, 1 / (1 + rate / 100)));
  const wav = outPath.replace(/\.mp3$/i, '.wav');
  const r = spawnSync(process.env.PIPER_BIN || 'piper', ['-m', model, '-i', txt, '-f', wav, '--length_scale', String(lengthScale.toFixed(3))], { encoding: 'utf8', timeout: 90000 });
  if (r.error || r.status !== 0 || !fs.existsSync(wav) || fs.statSync(wav).size <= 1200) {
    throw new Error(`Piper failed: ${r.error ? r.error.message : (r.stderr || '').slice(-300)}`);
  }
  return wav;
}

function synthesizeLine({ line, profile, rate, pitch, outPath, tmpDir }) {
  let lastErr = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      synthEdge({ text: line.text, voice: profile.voice, rate, pitch, outPath, tmpDir });
      assertNarrationAudible(outPath, `line ${line.id} (${profile.voice})`);
      return { file: outPath, engine: 'edge-tts' };
    } catch (err) {
      lastErr = err;
    }
  }
  try {
    console.log(`[audio] edge-tts failed for ${line.id} (${String(lastErr.message).slice(0, 120)}); trying Piper`);
    const wav = synthPiper({ text: line.text, rate, outPath, tmpDir });
    assertNarrationAudible(wav, `line ${line.id} (piper)`);
    return { file: wav, engine: 'piper' };
  } catch (piperErr) {
    throw new Error(`TTS failed for line ${line.id} "${line.text.slice(0, 50)}": ${lastErr.message} | Piper: ${piperErr.message}`);
  }
}

function voiceForChannel(channel, voices, speaker) {
  const ch = voices.channels[channel];
  if (!ch) throw new Error(`No voice config for channel ${channel}`);
  if (speaker === 'narrator') return { ...ch.narrator, speaker };
  const prof = ch.characters && ch.characters[speaker];
  if (!prof) throw new Error(`No voice profile for character "${speaker}" in channel ${channel}`);
  return { ...prof, speaker };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) { console.log('Usage: node studio/agents/audio.mjs --job <job_dir>'); return; }
  if (!opts.job) throw new Error('Missing --job <job_dir>.');
  const jobDir = path.resolve(opts.job);
  const script = readJson(path.join(jobDir, '01_script.json'));
  const shotlist = readJson(path.join(jobDir, '02_shotlist.json'));
  const voices = readJson(path.join(STUDIO_DIR, 'config', 'voices.json'));
  const channel = shotlist.channel || script.channel;
  const shots = shotlist.shots || [];
  if (shots.length === 0) throw new Error('02_shotlist.json has no shots.');

  console.log('=== Stage 2: Voice & SFX Studio ===');
  console.log(`Channel: ${channel}  Lines: ${script.lines.length}  Shots: ${shots.length}`);

  const sfxFiles = ensureSfx();
  const workDir = ensureDir(path.join(jobDir, 'audio_job'));

  // 1) Shot timeline + synthesize every line with its own speaker voice.
  const shotTimeline = [];
  let cursorShot = 0;
  const synth = [];
  let lineIndex = 0;
  for (const shot of shots) {
    const start = Number(cursorShot.toFixed(3));
    const end = Number((cursorShot + shot.duration).toFixed(3));
    shotTimeline.push({ id: shot.id, start, end, duration: shot.duration });
    cursorShot = end;
    const lines = (script.lines || []).filter((l) => l.shotId === shot.id);
    for (const line of lines) {
      lineIndex++;
      const profile = voiceForChannel(channel, voices, line.speaker);
      const emo = (voices.emotions && voices.emotions[line.emotion]) || { rate: 0, pitch: 0 };
      const rate = Math.max(-45, Math.min(45, (Number(profile.rate) || 0) + (Number(emo.rate) || 0)));
      const pitch = Math.max(-40, Math.min(40, (Number(profile.pitch) || 0) + (Number(emo.pitch) || 0)));
      const mp3 = path.join(workDir, `line_${String(lineIndex).padStart(3, '0')}.mp3`);
      console.log(`[audio] line ${line.id} speaker=${line.speaker} voice=${profile.voice} emotion=${line.emotion || 'neutral'} rate=${rate} pitch=${pitch}`);
      const out = synthesizeLine({ line, profile, rate, pitch, outPath: mp3, tmpDir: workDir });
      const rawDuration = probeDuration(out.file);
      synth.push({ line, profile, rate, pitch, file: out.file, engine: out.engine, rawDuration, shot });
    }
  }
  const totalDuration = Number(cursorShot.toFixed(3));
  if (synth.length === 0) throw new Error('Script has no dialogue lines. Refusing to build BGM-only audio.');

  // 2) Place lines inside their shot windows (with tempo fit only if a shot overflows).
  const placed = [];
  const shotById = new Map(shotTimeline.map((s) => [s.id, s]));
  for (const shotInfo of shotTimeline) {
    const items = synth.filter((s) => s.shot.id === shotInfo.id);
    if (items.length === 0) continue;
    const lead = 0.12;
    const tail = 0.08;
    const usable = Math.max(0.3, shotInfo.duration - lead - tail);
    const speechTotal = items.reduce((s, x) => s + x.rawDuration, 0);
    const pauseTotal = items.slice(0, -1).reduce((s, x) => s + Math.max(0, Number(x.line.pauseMs) || 0) / 1000, 0);
    const budget = Math.max(0.2, usable - pauseTotal);
    let atempo = 1.0;
    if (speechTotal > budget) {
      atempo = Math.min(2.0, speechTotal / budget);
      console.log(`[audio] shot ${shotInfo.id}: ${speechTotal.toFixed(2)}s speech in ${(budget + pauseTotal).toFixed(2)}s window, tempo x${atempo.toFixed(2)}`);
    }
    let cursor = shotInfo.start + lead;
    items.forEach((item, idx) => {
      const scaled = item.rawDuration / atempo;
      const maxDur = Math.max(0.15, Math.min(scaled, shotInfo.end - 0.05 - cursor));
      if (maxDur < scaled - 0.05) console.log(`[audio] warning: line ${item.line.id} trimmed to fit shot ${shotInfo.id}`);
      const start = Number(cursor.toFixed(3));
      const duration = Number(maxDur.toFixed(3));
      placed.push({
        id: item.line.id,
        shotId: shotInfo.id,
        speaker: item.line.speaker,
        voice: item.profile.voice,
        emotion: item.line.emotion || 'neutral',
        text: item.line.text,
        file: item.file,
        start,
        end: Number((start + duration).toFixed(3)),
        duration,
        atempo: Number(atempo.toFixed(3)),
        rate: item.rate,
        pitch: item.pitch,
      });
      cursor = start + scaled + (idx < items.length - 1 ? Math.max(0, Number(item.line.pauseMs) || 0) / 1000 : 0);
    });
  }

  // 3) SFX cues at shot starts.
  const sfxHits = [];
  for (const shot of shots) {
    const cue = String(shot.sfxCue || 'none').toLowerCase();
    if (cue === 'none' || !sfxFiles[cue]) continue;
    const info = shotById.get(shot.id);
    sfxHits.push({ cue, shotId: shot.id, at: Number((info.start + 0.05).toFixed(3)), file: sfxFiles[cue] });
  }

  // 4) BGM: heroic theme uses bgm.mp3 only; all other themes use channel track.
  const bgm = resolveBgm({ channel, theme: shotlist.theme || script.theme });
  console.log(`BGM: ${bgm.path ? `${path.basename(bgm.path)} (theme=${bgm.theme}, ${bgm.title})` : `none found for theme=${bgm.theme}`}`);

  // 5) Mix graph.
  const inputs = [];
  const filters = [];
  placed.forEach((p, i) => {
    inputs.push('-i', p.file);
    const ms = Math.round(p.start * 1000);
    let chain = `[${i}:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo`;
    if (p.atempo > 1.005) chain += `,atempo=${p.atempo.toFixed(3)}`;
    chain += `,atrim=0:${p.duration.toFixed(3)},asetpts=PTS-STARTPTS,adelay=${ms}|${ms},volume=1.0[v${i}]`;
    filters.push(chain);
  });
  filters.push(`${placed.map((_, i) => `[v${i}]`).join('')}amix=inputs=${placed.length}:normalize=0:duration=longest[voiceraw]`);
  filters.push('[voiceraw]asplit=2[voiceMix][voiceCheck]');

  const sfxLabels = [];
  sfxHits.forEach((hit, k) => {
    const idx = placed.length + k;
    inputs.push('-i', hit.file);
    const ms = Math.round(hit.at * 1000);
    const gain = EMOTION_SFX_GAIN[hit.cue] || 0.7;
    filters.push(`[${idx}:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${gain},adelay=${ms}|${ms}[s${k}]`);
    sfxLabels.push(`[s${k}]`);
  });
  if (sfxLabels.length > 0) {
    filters.push(`${sfxLabels.join('')}amix=inputs=${sfxLabels.length}:normalize=0:duration=longest[sfx]`);
  } else {
    inputs.push('-f', 'lavfi', '-i', `anullsrc=r=44100:cl=stereo`);
    filters.push(`[${inputs.length / 2 - 1}:a]atrim=0:${totalDuration}[sfx]`);
  }

  const hasBgm = Boolean(bgm.path);
  if (hasBgm) {
    const bgmIdx = placed.length + sfxHits.length + (sfxLabels.length > 0 ? 0 : 1);
    inputs.push('-stream_loop', '-1', '-i', bgm.path);
    // Duck ~22 dB under speech: base 0.26, under speech 0.022 (0.26 * 10^(-21.5/20)).
    const speechExpr = placed.map((p) => `between(t,${p.start.toFixed(3)},${p.end.toFixed(3)})`).join('+');
    filters.push(
      `[${bgmIdx}:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,atrim=0:${totalDuration},` +
      `volume='if(gt(${speechExpr},0),0.022,0.26)':eval=frame[bgmduck]`
    );
    filters.push(
      `[voiceMix][sfx][bgmduck]amix=inputs=3:normalize=0:duration=longest,apad=whole_dur=${totalDuration},atrim=0:${totalDuration},` +
      `loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100[aout]`
    );
  } else {
    filters.push(
      `[voiceMix][sfx]amix=inputs=2:normalize=0:duration=longest,apad=whole_dur=${totalDuration},atrim=0:${totalDuration},` +
      `loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100[aout]`
    );
  }
  filters.push(`[voiceCheck]apad=whole_dur=${totalDuration},atrim=0:${totalDuration}[vcheck]`);

  const audioPath = path.join(jobDir, 'audio.m4a');
  const voiceCheckPath = path.join(workDir, 'voicecheck.wav');
  console.log('[audio] Mixing voices + SFX + ducked BGM...');
  runFfmpeg([
    '-y', ...inputs,
    '-filter_complex', filters.join(';'),
    '-map', '[aout]', '-c:a', 'aac', '-b:a', '192k', '-ar', '44100', '-t', String(totalDuration), '-movflags', '+faststart', audioPath,
    '-map', '[vcheck]', '-c:a', 'pcm_s16le', '-ar', '44100', '-t', String(totalDuration), voiceCheckPath,
  ], 'audio mix', { timeout: 300000 });

  // 6) Loudness gates.
  const voiceLevel = assertNarrationAudible(voiceCheckPath, 'narration voice mix', { minMeanDb: -45, minMaxDb: -35 });
  const finalLevel = assertNarrationAudible(audioPath, 'final audio mix', { minMeanDb: -45, minMaxDb: -30 });
  const finalDuration = probeDuration(audioPath);
  if (Math.abs(finalDuration - totalDuration) > 0.6) {
    throw new Error(`Audio duration mismatch: ${finalDuration.toFixed(2)}s, expected ${totalDuration}s`);
  }

  // 7) Manifest.
  const manifest = {
    channel,
    format: script.format || shotlist.format,
    totalDuration,
    audioFile: 'audio.m4a',
    theme: bgm.theme,
    bgm: bgm.path ? { path: bgm.path, title: bgm.title, artist: bgm.artist, license: bgm.license, attribution: bgm.attribution, duckDb: -21.5 } : null,
    voiceCheck: { meanDb: voiceLevel.meanDb, maxDb: voiceLevel.maxDb },
    audioLevels: { meanDb: finalLevel.meanDb, maxDb: finalLevel.maxDb },
    shots: shotTimeline,
    lines: placed.map(({ file, ...rest }) => rest),
    sfx: sfxHits.map(({ cue, at, shotId }) => ({ cue, at, shotId })),
  };
  writeJson(path.join(jobDir, '03_audio_manifest.json'), manifest);
  console.log(`[audio] narration mean ${voiceLevel.meanDb} dB, final mix mean ${finalLevel.meanDb} dB, ${finalDuration.toFixed(2)}s`);
  console.log(`[audio] OK ${path.relative(process.cwd(), audioPath)} + 03_audio_manifest.json (${placed.length} lines, ${sfxHits.length} SFX)`);
}

main().catch((err) => {
  console.error(`audio failed: ${err.message}`);
  process.exitCode = 1;
});
