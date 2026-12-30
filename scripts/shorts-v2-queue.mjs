#!/usr/bin/env node
// shorts-v2 queue wrapper: scene JSON -> guard -> render -> QC -> (R2) -> private test | schedule.
// Replaces the old blue-box path (scripts/auto-generate-and-queue.mjs short render).
//
// Modes (exactly one; default is --private-test):
//   --dry-run       render + QC only, file stays local. No upload, no schedule.
//   --private-test  render + QC, upload mp4 to R2 (key shorts-v2/<channel>/<slug>.mp4),
//                   print publish-youtube workflow inputs with privacy_status=private.
//                   Does NOT insert a schedule row. Verify in Studio first.
//   --schedule      render + QC, upload to R2, insert schedule row via
//                   POST {NEXT_PUBLIC_API_URL}/api/agent-reach/schedule.
//                   Requires --scheduled-at <future ISO timestamp with timezone>.
//                   Explicit flag only; use only after private-test verification
//                   for that channel/style has passed.
//
// Refuses (nonzero exit) if the guard BLOCKS (python exit 2) or QC fails (exit 3),
// or if the pre-upload report shows guard issues / QC pass=false. No partial queueing.
//
// Env names only (values from Actions secrets / local env, never printed):
//   PYTHON_BIN, SHORTS_V2_OUT, KOKORO_MODEL_DIR, NEXUS_ASSETS_DIR, HINDI_TTS_CMD,
//   SHORTS_V2_DATA_DIR,
//   R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_BASE_URL,
//   NEXT_PUBLIC_API_URL, AGENT_REACH_API_KEY,
//   YOUTUBE_CHANNEL_ID_NEXUS_NODE, YOUTUBE_CHANNEL_ID_ACADEMIC_BIOHACKER,
//   YOUTUBE_CHANNEL_ID_NATKHAT_TOONS
// Schedule contract verified 2026-12-31 against repo source
// (pages/api/agent-reach/schedule.ts + legacy caller
// scripts/auto-generate-and-queue.mjs insertSchedule): auth is
// `Authorization: Bearer <AGENT_REACH_API_KEY>`; payload is exactly
// {title, platform, type, channel, scheduledAt, mediaUrl, caption} where
// channel is the YouTube channel ID (UC...), scheduledAt is a future ISO
// timestamp with timezone, mediaUrl must be a public HTTPS URL, caption
// non-empty; response 201 {success:true, data:{id, status:'scheduled', ...}}.
// TODO(verify-before-merge): confirm exact R2_* names against the live
// repo/Vercel env (boolean presence only).
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE_DIR = path.join(ROOT, 'pipeline', 'shorts-v2');

function parseArgs(argv) {
  const args = { scene: null, mode: 'private-test', scheduledAt: null };
  let modeSet = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--scene') args.scene = argv[++i];
    else if (a === '--scheduled-at') args.scheduledAt = argv[++i];
    else if (['--dry-run', '--private-test', '--schedule'].includes(a)) {
      const m = a.slice(2);
      if (modeSet && modeSet !== m) throw new Error(`conflicting modes: --${modeSet} and ${a} (pick exactly one)`);
      modeSet = m;
    }
    else throw new Error(`unknown arg: ${a}`);
  }
  if (modeSet) args.mode = modeSet;
  if (!args.scene) throw new Error('usage: node scripts/shorts-v2-queue.mjs --scene <scene.json> [--dry-run|--private-test|--schedule --scheduled-at <ISO timestamp>]');
  if (args.mode === 'schedule') args.scheduledAt = validateScheduledAt(args.scheduledAt);
  else if (args.scheduledAt) throw new Error('--scheduled-at is only valid with --schedule');
  return args;
}

// Mirrors normalizeScheduledAt in pages/api/agent-reach/schedule.ts: future
// ISO timestamp with an explicit timezone (Z or +/-HH:MM). Returns the
// normalized UTC ISO string the API stores.
function validateScheduledAt(value) {
  if (!value) throw new Error('--schedule requires --scheduled-at <future ISO timestamp, e.g. 2027-01-04T14:00:00Z>');
  if (!/(Z|[+-]\d{2}:\d{2})$/i.test(value)) throw new Error(`--scheduled-at must include a timezone (Z or +HH:MM): ${value}`);
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) throw new Error(`--scheduled-at is not a valid timestamp: ${value}`);
  if (parsed.getTime() <= Date.now()) throw new Error(`--scheduled-at must be in the future: ${value}`);
  return parsed.toISOString();
}

// Mirrors validPublicVideoUrl in the schedule route: scheduled rows require a
// public HTTPS mediaUrl (an r2:// key or localhost URL is rejected with 400).
function validatePublicMediaUrl(mediaUrl) {
  let url;
  try { url = new URL(mediaUrl); } catch { throw new Error(`mediaUrl is not a valid URL: ${mediaUrl}`); }
  const host = url.hostname;
  const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':');
  if (url.protocol !== 'https:' || !host.includes('.') || isIp || url.username || url.password ||
      host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error(`--schedule requires a public HTTPS mediaUrl (set R2_PUBLIC_BASE_URL); got: ${mediaUrl}`);
  }
  return mediaUrl;
}

function requireEnv(names) {
  const missing = names.filter((n) => !process.env[n]);
  if (missing.length) throw new Error(`missing required env (names only): ${missing.join(', ')}`);
}

function runPython(scenePath) {
  return new Promise((resolve, reject) => {
    const py = process.env.PYTHON_BIN || 'python3';
    const child = spawn(py, [path.join(ENGINE_DIR, 'make_short.py'), scenePath], {
      cwd: ENGINE_DIR, env: process.env,
    });
    let out = '', err = '';
    child.stdout.on('data', (d) => { out += d; process.stdout.write(d); });
    child.stderr.on('data', (d) => { err += d; process.stderr.write(d); });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, out, err }));
  });
}

async function uploadToR2(localFile, key) {
  requireEnv(['R2_ENDPOINT', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET']);
  // Dynamic import: only needed outside --dry-run. Repo must carry
  // @aws-sdk/client-s3 as a dependency (same pattern as existing R2 code).
  const { S3Client, PutObjectCommand } = await import('@aws-sdk/client-s3');
  const s3 = new S3Client({
    region: 'auto',
    endpoint: process.env.R2_ENDPOINT,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    },
  });
  await s3.send(new PutObjectCommand({
    Bucket: process.env.R2_BUCKET, Key: key,
    Body: createReadStream(localFile), ContentType: 'video/mp4',
  }));
  const base = (process.env.R2_PUBLIC_BASE_URL || '').replace(/\/$/, '');
  return base ? `${base}/${key}` : `r2://${process.env.R2_BUCKET}/${key}`;
}

async function insertSchedule({ scene, mediaUrl, scheduledAt, channelId }) {
  requireEnv(['NEXT_PUBLIC_API_URL', 'AGENT_REACH_API_KEY']);
  // Exact legacy contract (schedule.ts handlePost + auto-generate-and-queue
  // insertSchedule): channel is the YouTube channel ID, not the scene slug;
  // status is derived server-side from scheduledAt, never sent by the client.
  const caption = [scene.caption, scene.description, scene.title].find((v) => typeof v === 'string' && v.trim())?.trim() || '';
  if (!scene.title || scene.title.trim().length > 200) throw new Error('scene.title missing or over 200 chars (schedule API limit)');
  if (!caption || caption.length > 2200) throw new Error('caption missing or over 2200 chars (schedule API limit)');
  const payload = {
    title: scene.title.trim(),
    platform: 'youtube',
    type: 'short',
    channel: channelId,
    scheduledAt,
    mediaUrl: validatePublicMediaUrl(mediaUrl),
    caption,
  };
  const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, '')}/api/agent-reach/schedule`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${process.env.AGENT_REACH_API_KEY}`,
    },
    body: JSON.stringify(payload),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`schedule insert failed: HTTP ${res.status} ${JSON.stringify(body)?.slice(0, 300) ?? ''}`);
  // 201 {success:true, data:{id, channel, status:'scheduled', scheduledAt, ...}}
  const row = body?.data;
  if (body?.success !== true || !row?.id || row.channel !== channelId || row.status !== 'scheduled') {
    throw new Error(`schedule insert returned unexpected shape: ${JSON.stringify(body)?.slice(0, 300)}`);
  }
  return row;
}

const CHANNEL_ID_ENV = {
  'nexus-node': 'YOUTUBE_CHANNEL_ID_NEXUS_NODE',
  'academic-biohacker': 'YOUTUBE_CHANNEL_ID_ACADEMIC_BIOHACKER',
  'natkhat-toons': 'YOUTUBE_CHANNEL_ID_NATKHAT_TOONS',
};

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const scenePath = path.resolve(args.scene);
  const scene = JSON.parse(await readFile(scenePath, 'utf8'));

  // --schedule preflight: fail before rendering/uploading/calling the API if
  // anything the schedule contract needs is missing (scheduledAt already
  // validated in parseArgs).
  let channelId = null;
  if (args.mode === 'schedule') {
    const idEnv = CHANNEL_ID_ENV[scene.channel];
    if (!idEnv) throw new Error(`unknown scene.channel for --schedule: ${scene.channel} (expected one of ${Object.keys(CHANNEL_ID_ENV).join(', ')})`);
    requireEnv(['NEXT_PUBLIC_API_URL', 'AGENT_REACH_API_KEY', 'R2_PUBLIC_BASE_URL', idEnv]);
    channelId = process.env[idEnv].trim();
    if (!/^UC[\w-]{22}$/.test(channelId)) throw new Error(`${idEnv} must be a YouTube channel ID (UC...), not a slug/handle`);
    if (!scene.title?.trim() || scene.title.trim().length > 200) throw new Error('scene.title missing or over 200 chars (schedule API limit)');
    const caption = [scene.caption, scene.description, scene.title].find((v) => typeof v === 'string' && v.trim())?.trim() || '';
    if (!caption || caption.length > 2200) throw new Error('caption missing or over 2200 chars (schedule API limit)');
    validatePublicMediaUrl(`${process.env.R2_PUBLIC_BASE_URL.replace(/\/$/, '')}/probe.mp4`);
  }

  const { code, out } = await runPython(scenePath);
  if (code === 2) { console.error('REFUSED: dedupe/title guard BLOCKED this scene. Nothing queued.'); process.exit(2); }
  if (code === 3) { console.error('REFUSED: QC failed. Nothing queued.'); process.exit(3); }
  if (code !== 0) { console.error(`REFUSED: render failed (python exit ${code}). Nothing queued.`); process.exit(code || 1); }

  const mp4 = (out.match(/^MP4=(.+)$/m) || [])[1];
  const reportPath = (out.match(/^REPORT_JSON=(.+)$/m) || [])[1];
  if (!mp4 || !reportPath) { console.error('REFUSED: render did not report MP4/REPORT_JSON paths.'); process.exit(1); }

  // Belt-and-braces: re-check the report itself, don't trust exit code alone.
  const report = JSON.parse(await readFile(reportPath, 'utf8'));
  if (report.guard?.issues?.length || report.qc?.pass !== true) {
    console.error('REFUSED: pre-upload report shows guard issues or QC not passed. Nothing queued.');
    process.exit(1);
  }
  console.log(`Guard: ${report.guard.verdict} | QC pass: ${report.qc.pass} | ${report.qc.duration_s}s | ${report.qc.loudness_input_i_LUFS} LUFS`);

  if (args.mode === 'dry-run') {
    console.log(`DRY-RUN OK (file only, no upload/schedule): ${mp4}`);
    return;
  }

  const key = `shorts-v2/${scene.channel}/${scene.slug}.mp4`;
  const mediaUrl = await uploadToR2(mp4, key);
  console.log(`Uploaded to R2 key: ${key}`);

  if (args.mode === 'private-test') {
    const idEnv = CHANNEL_ID_ENV[scene.channel];
    console.log('PRIVATE-TEST next step — dispatch publish-youtube.yml with inputs:');
    console.log(JSON.stringify({
      channel: scene.channel,
      expected_channel_id: (idEnv && process.env[idEnv]) || `<set ${idEnv}>`,
      video_key: key,
      privacy_status: 'private',
      title: scene.title,
    }, null, 2));
    console.log('No schedule row inserted. Verify the private upload in Studio before any --schedule run.');
    return;
  }

  // --schedule (explicit only)
  const row = await insertSchedule({ scene, mediaUrl, scheduledAt: args.scheduledAt, channelId });
  console.log('Schedule row inserted:', JSON.stringify(row));
}

main().catch((e) => { console.error(e.message); process.exit(1); });
