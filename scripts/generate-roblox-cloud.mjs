import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { pipeline } from 'node:stream/promises';

const required = (k) => {
  const v = process.env[k];
  if (!v) throw new Error(`Missing env var: ${k}`);
  return v;
};

const apiBase = (process.env.API_BASE_URL || 'https://monetization-dashboard-rho.vercel.app').replace(/\/$/, '');
const apiKey = required('AGENT_REACH_API_KEY');
const accountId = required('R2_ACCOUNT_ID');
const bucket = process.env.R2_BUCKET_NAME || 'dailybyte-video-storage';
const publicBase = (process.env.R2_PUBLIC_URL || 'https://pub-994ab50f9b92ceb5b31e55bb993fba3e.r2.dev').replace(/\/$/, '');
const bgKey = process.env.ROBLOX_BG_R2_KEY || 'assets/roblox_bg.mp4';

const s3 = new S3Client({
  region: 'auto',
  endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: required('R2_ACCESS_KEY_ID'),
    secretAccessKey: required('R2_SECRET_ACCESS_KEY'),
  },
});

const STORIES = [
  {
    title: 'In This Town Never Wave Back At 3 AM',
    lines: [
      'In this town, nobody waves back after three AM.',
      'Not because people are rude, but because the streetlights flicker twice.',
      'If someone waves from across the street, keep walking.',
      'Because when I looked back last night, nobody was standing there.',
    ],
  },
  {
    title: 'In This Town Every Door Has Two Locks',
    lines: [
      'In this town, every front door has two locks.',
      'The top one keeps people out.',
      'The bottom one is only locked from the outside.',
      'Nobody tells new neighbors why until their first blackout.',
    ],
  },
];

async function ensureBg(dest) {
  if (fs.existsSync(dest)) return;
  try {
    const res = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: bgKey }));
    await pipeline(res.Body, fs.createWriteStream(dest));
    return;
  } catch (err) {
    const isMissing = err?.name === 'NoSuchKey' || err?.Code === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404;
    if (!isMissing) throw err;
  }

  console.log(`Background key ${bgKey} missing in R2; generating fallback loop...`);
  execFileSync('ffmpeg', [
    '-y',
    '-f', 'lavfi',
    '-i', 'color=c=0x111528:s=1080x1920:r=30:d=12',
    '-f', 'lavfi',
    '-i', 'anoisesrc=c=pink:r=44100:a=0.02:d=12',
    '-vf', "geq=r='17+24*sin(2*PI*(X/1080+T/6))':g='21+18*cos(2*PI*(Y/1920+T/8))':b='40+35*sin(2*PI*((X+Y)/1500+T/5))'",
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-shortest',
    dest,
  ], { stdio: 'inherit' });

  await s3.send(new PutObjectCommand({
    Bucket: bucket,
    Key: bgKey,
    Body: fs.readFileSync(dest),
    ContentType: 'video/mp4',
  }));
  console.log(`Uploaded fallback background to R2: ${bgKey}`);
}

const story = STORIES[Math.floor(Math.random() * STORIES.length)];
const workDir = path.resolve('tmp_roblox');
fs.mkdirSync(workDir, { recursive: true });
const bgPath = path.join(workDir, 'roblox_bg.mp4');
const outPath = path.join(workDir, `out_${Date.now()}.mp4`);

await ensureBg(bgPath);

const duration = 20;
const text = story.lines.join('\\n\\n').replace(/[':]/g, '');
const drawtext = `drawtext=text='${text}':fontcolor=white:fontsize=54:x=(w-text_w)/2:y=(h-text_h)/2:box=1:boxcolor=black@0.55:boxborderw=24:line_spacing=18`;

execFileSync('ffmpeg', [
  '-y',
  '-stream_loop', '-1',
  '-i', bgPath,
  '-t', String(duration),
  '-vf', `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,${drawtext}`,
  '-c:v', 'libx264',
  '-preset', 'fast',
  '-pix_fmt', 'yuv420p',
  '-c:a', 'aac',
  '-movflags', '+faststart',
  outPath,
], { stdio: 'inherit' });

const key = `CLIPNEST7876_ROBLOX_${Date.now()}.mp4`;
await s3.send(new PutObjectCommand({
  Bucket: bucket,
  Key: key,
  Body: fs.readFileSync(outPath),
  ContentType: 'video/mp4',
}));

const video_url = `${publicBase}/${key}`;
const scheduledAt = new Date();
scheduledAt.setUTCHours(11, 0, 0, 0);
if (scheduledAt <= new Date()) scheduledAt.setUTCDate(scheduledAt.getUTCDate() + 1);

const res = await fetch(`${apiBase}/api/agent-reach/schedule`, {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    title: story.title,
    platform: 'instagram',
    type: 'reel',
    channel: 'CLIPNEST7876',
    scheduledAt: scheduledAt.toISOString(),
    mediaUrl: video_url,
    caption: `${story.title} #roblox #robloxstories #storytime`,
  }),
});

if (!res.ok) throw new Error(`Schedule failed: ${res.status} ${await res.text()}`);
console.log(`Queued: ${story.title} -> ${scheduledAt.toISOString()}`);
