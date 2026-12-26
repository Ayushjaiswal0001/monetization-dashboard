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
const LOCAL_BG_CANDIDATES = [
  process.env.ROBLOX_BG_LOCAL,
  path.resolve('assets/backgrounds/clipnest7876.mp4'),
  path.resolve('assets/backgrounds/clipnest.mp4'),
  path.resolve('assets/backgrounds/default.mp4'),
  'D:/roblox-pool/assets/roblox_bg.mp4',
].filter(Boolean);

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

function escapeDrawtext(text) {
  return String(text)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/:/g, '\\:')
    .replace(/%/g, '\\%')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]')
    .replace(/\{/g, '\\{')
    .replace(/\}/g, '\\}')
    .replace(/;/g, '\\;')
    .replace(/\r?\n/g, ' ');
}

function escapeFilterPath(filePath) {
  return filePath.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
}

function resolveFont() {
  const windir = process.env.WINDIR || 'C:/Windows';
  const candidates = [
    process.env.DRAWTEXT_FONT,
    path.join(windir, 'Fonts', 'arialbd.ttf'),
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  throw new Error(`No drawtext font found. Set DRAWTEXT_FONT to a .ttf path. Checked: ${candidates.join(', ')}`);
}

function wrapText(text, maxChars, maxLines) {
  const words = String(text).replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const allLines = [];
  let current = '';
  for (const rawWord of words) {
    let word = rawWord;
    while (word.length > maxChars) {
      if (current) { allLines.push(current); current = ''; }
      allLines.push(word.slice(0, maxChars));
      word = word.slice(maxChars);
    }
    if (!word) continue;
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) current = candidate;
    else {
      if (current) allLines.push(current);
      current = word;
    }
  }
  if (current) allLines.push(current);
  if (allLines.length === 0) return [''];
  if (allLines.length <= maxLines) return allLines;
  const kept = allLines.slice(0, maxLines);
  const last = kept[maxLines - 1];
  kept[maxLines - 1] = last.length >= maxChars ? `${last.slice(0, maxChars - 1)}…` : `${last}…`;
  return kept;
}

function drawtext(label, nextLabel, text, fontSize, color, y, extra = {}) {
  const options = [
    `text='${escapeDrawtext(text)}'`,
    `fontfile='${escapeFilterPath(resolveFont())}'`,
    `fontsize=${fontSize}`,
    `fontcolor=${color}`,
    'x=(w-text_w)/2',
    `y=${y}`,
    `borderw=${extra.borderw ?? 6}`,
    `bordercolor=${extra.bordercolor ?? 'black'}`,
    'shadowcolor=black@0.6',
    'shadowx=2',
    'shadowy=2',
  ];
  if (extra.box !== false) {
    options.push('box=1', `boxcolor=${extra.boxcolor ?? 'black@0.55'}`, `boxborderw=${extra.boxborderw ?? 14}`);
  }
  if (extra.enable) options.push(`enable='${extra.enable}'`);
  return `[${label}]drawtext=${options.join(':')}[${nextLabel}]`;
}

async function ensureBg(dest) {
  if (fs.existsSync(dest) && fs.statSync(dest).size > 1024) return;
  try {
    const res = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: bgKey }));
    await pipeline(res.Body, fs.createWriteStream(dest));
    if (fs.existsSync(dest) && fs.statSync(dest).size > 1024) return;
  } catch (err) {
    const isMissing = err?.name === 'NoSuchKey' || err?.Code === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404;
    if (!isMissing) throw err;
  }

  // No dark solid fallback: use a real local background if present, otherwise fail loudly.
  for (const candidate of LOCAL_BG_CANDIDATES) {
    if (candidate && fs.existsSync(candidate) && fs.statSync(candidate).size > 1024) {
      fs.copyFileSync(candidate, dest);
      try {
        await s3.send(new PutObjectCommand({
          Bucket: bucket,
          Key: bgKey,
          Body: fs.readFileSync(dest),
          ContentType: 'video/mp4',
        }));
        console.log(`Uploaded local background to R2: ${bgKey}`);
      } catch (uploadErr) {
        console.warn(`Could not upload local background to R2: ${uploadErr.message}`);
      }
      return;
    }
  }

  throw new Error(
    `No background video found in R2 (${bgKey}) or locally. Refusing to generate a blank screen. ` +
    `Upload assets/roblox_bg.mp4 to R2 key ${bgKey}, or set ROBLOX_BG_LOCAL to a local .mp4 path.`
  );
}

function buildFilterGraph(story, duration, hue = 325) {
  const parts = [
    `[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,fps=30,eq=gamma=1.45:brightness=0.08:saturation=1.35:contrast=1.04,hue=h=${hue}[bgv]`,
  ];

  // Queue all text lines: title (y=260 max 2 lines), captions (y=1220 max 3 lines), handle (y=1580)
  const items = [];
  wrapText(story.title, 26, 2).forEach((line, index) => {
    items.push({ text: line, fontSize: 44, color: '0xFDE047', y: 260 + index * 56, extra: { borderw: 4, boxcolor: 'black@0.62', boxborderw: 14 } });
  });

  const slot = duration / Math.max(1, story.lines.length);
  story.lines.forEach((line, lineIndex) => {
    const start = lineIndex * slot;
    const end = lineIndex === story.lines.length - 1 ? duration : (lineIndex + 1) * slot - 0.02;
    wrapText(line, 22, 3).forEach((wrappedLine, wrappedIndex) => {
      items.push({
        text: wrappedLine,
        fontSize: 54,
        color: 'white',
        y: 1220 + wrappedIndex * 68,
        extra: { borderw: 6, enable: `between(t,${start.toFixed(2)},${end.toFixed(2)})` },
      });
    });
  });

  items.push({
    text: '@clipnest7876',
    fontSize: 32,
    color: 'white@0.55',
    y: 1580,
    extra: { box: false, borderw: 2, bordercolor: 'black@0.4' },
  });

  let current = 'bgv';
  items.forEach((item, index) => {
    const next = index === items.length - 1 ? 'final' : `t${index}`;
    parts.push(drawtext(current, next, item.text, item.fontSize, item.color, item.y, item.extra));
    current = next;
  });
  return parts.join(';');
}

const story = STORIES[Math.floor(Math.random() * STORIES.length)];
const workDir = path.resolve('tmp_roblox');
fs.mkdirSync(workDir, { recursive: true });
const bgPath = path.join(workDir, 'roblox_bg.mp4');
const outPath = path.join(workDir, `out_${Date.now()}.mp4`);

await ensureBg(bgPath);

const duration = 20;
const filterGraph = buildFilterGraph(story, duration);

execFileSync('ffmpeg', [
  '-y',
  '-stream_loop', '-1',
  '-i', bgPath,
  '-filter_complex', filterGraph,
  '-map', '[final]',
  '-map', '0:a:0?',
  '-t', String(duration),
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
