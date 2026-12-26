/**
 * Small shared media helpers for studio agents (FFmpeg + FFprobe).
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

export const FFMPEG = process.env.FFMPEG_BIN || 'ffmpeg';
export const FFPROBE = FFMPEG.replace(/ffmpeg(\.exe)?$/i, 'ffprobe$1');

export function runFfmpeg(args, label, opts = {}) {
  const r = spawnSync(FFMPEG, args, { encoding: opts.encoding === 'buffer' ? 'buffer' : 'utf8', timeout: opts.timeout || 300000, maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw new Error(`${label || 'ffmpeg'} failed to start: ${r.error.message}`);
  if (r.status !== 0) {
    const errText = opts.encoding === 'buffer' ? String(r.stderr || '') : (r.stderr || '');
    throw new Error(`${label || 'ffmpeg'} failed (exit ${r.status}):\n${errText.slice(-2500)}`);
  }
  return r;
}

export function probeDuration(filePath) {
  const r = spawnSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', filePath], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffprobe failed for ${filePath}: ${(r.stderr || '').slice(-400)}`);
  const d = Number(String(r.stdout || '').trim());
  if (!Number.isFinite(d) || d <= 0) throw new Error(`Could not read duration for ${filePath}`);
  return d;
}

/**
 * Run FFmpeg volumedetect on a media file. Returns mean/max in dB (or null).
 */
export function measureVolume(filePath) {
  const r = spawnSync(FFMPEG, ['-hide_banner', '-i', filePath, '-vn', '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8', timeout: 120000 });
  const text = `${r.stdout || ''}\n${r.stderr || ''}`;
  if (r.status !== 0) throw new Error(`volumedetect failed for ${filePath}: ${text.slice(-500)}`);
  const meanMatch = text.match(/mean_volume:\s*(-?[\d.]+)\s*dB/);
  const maxMatch = text.match(/max_volume:\s*(-?[\d.]+)\s*dB/);
  if (!meanMatch || !maxMatch) throw new Error(`volumedetect found no audio levels in ${filePath}`);
  return { meanDb: Number(meanMatch[1]), maxDb: Number(maxMatch[1]) };
}

/**
 * Fail loudly when a narration track is missing, empty, or silent.
 */
export function assertNarrationAudible(filePath, label = 'narration', { minMeanDb = -45, minMaxDb = -35 } = {}) {
  if (!filePath || !fs.existsSync(filePath)) throw new Error(`${label}: file missing (${filePath || 'no path'})`);
  const size = fs.statSync(filePath).size;
  if (size < 2000) throw new Error(`${label}: file is empty or too small (${size} bytes)`);
  const { meanDb, maxDb } = measureVolume(filePath);
  if (!(meanDb > minMeanDb)) {
    throw new Error(`${label}: SILENT/too quiet (mean_volume ${meanDb} dB, need > ${minMeanDb} dB, max ${maxDb} dB) -> ${filePath}`);
  }
  if (!(maxDb > minMaxDb)) {
    throw new Error(`${label}: no audible peaks (max_volume ${maxDb} dB, need > ${minMaxDb} dB, mean ${meanDb} dB) -> ${filePath}`);
  }
  return { meanDb, maxDb };
}

export function probeMedia(filePath) {
  const r = spawnSync(FFPROBE, [
    '-v', 'error', '-show_streams', '-show_format', '-of', 'json', filePath,
  ], { encoding: 'utf8', timeout: 60000 });
  if (r.status !== 0) throw new Error(`ffprobe failed for ${filePath}: ${(r.stderr || '').slice(-400)}`);
  const json = JSON.parse(r.stdout || '{}');
  const streams = json.streams || [];
  const v = streams.find((s) => s.codec_type === 'video') || null;
  const a = streams.find((s) => s.codec_type === 'audio') || null;
  return {
    video: v ? { codec: v.codec_name, width: Number(v.width), height: Number(v.height), fps: parseFps(v.r_frame_rate) } : null,
    audio: a ? { codec: a.codec_name, sampleRate: Number(a.sample_rate), channels: Number(a.channels), bitRate: Number(a.bit_rate || 0) } : null,
    duration: Number((json.format && json.format.duration) || 0),
    size: Number((json.format && json.format.size) || 0),
  };
}

function parseFps(rate) {
  const m = String(rate || '').match(/^(\d+)\/(\d+)$/);
  if (!m) return Number(rate) || 0;
  const a = Number(m[1]); const b = Number(m[2]);
  return b ? Number((a / b).toFixed(3)) : 0;
}

export function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true });
  return p;
}

export function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function writeJson(file, data) {
  ensureDir(path.dirname(file));
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
}
