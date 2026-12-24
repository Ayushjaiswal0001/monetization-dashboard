import fs from 'node:fs';
import path from 'node:path';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

const READY_DIR = path.resolve('ready_roblox');
const UPLOADED_DIR = path.join(READY_DIR, 'uploaded');
fs.mkdirSync(UPLOADED_DIR, { recursive: true });

const required = (k) => {
  const v = process.env[k];
  if (!v) throw new Error(`Missing env var: ${k}`);
  return v;
};

const apiBase = (process.env.API_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || 'https://monetization-dashboard-rho.vercel.app').replace(/\/$/, '');
const apiKey = required('AGENT_REACH_API_KEY');
const accountId = required('R2_ACCOUNT_ID');
const bucket = process.env.R2_BUCKET_NAME || 'dailybyte-video-storage';
const publicBase = (process.env.R2_PUBLIC_URL || 'https://pub-994ab50f9b92ceb5b31e55bb993fba3e.r2.dev').replace(/\/$/, '');

const s3 = new S3Client({
  region: 'auto',
  endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: required('R2_ACCESS_KEY_ID'),
    secretAccessKey: required('R2_SECRET_ACCESS_KEY'),
  },
});

const files = fs.readdirSync(READY_DIR)
  .filter((f) => f.toLowerCase().endsWith('.mp4'))
  .sort();

if (!files.length) {
  console.log('No .mp4 files found in ready_roblox\\');
  process.exit(0);
}

const baseDate = new Date();
baseDate.setUTCHours(11, 0, 0, 0); // 11:00 UTC = 16:30 IST
if (baseDate <= new Date()) baseDate.setUTCDate(baseDate.getUTCDate() + 1);

for (let i = 0; i < files.length; i++) {
  const file = files[i];
  const fullPath = path.join(READY_DIR, file);
  const title = path.basename(file, path.extname(file)).replace(/[-_]+/g, ' ').trim();
  const key = `CLIPNEST7876_ROBLOX_${Date.now()}_${i}.mp4`;

  console.log(`\n[${i + 1}/${files.length}] Uploading ${file} -> ${key}`);
  await s3.send(new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: fs.readFileSync(fullPath),
    ContentType: 'video/mp4',
  }));

  const videoUrl = `${publicBase}/${key}`;
  const scheduledAt = new Date(baseDate.getTime() + i * 86400_000).toISOString();

  const res = await fetch(`${apiBase}/api/agent-reach/schedule`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      platform: 'instagram',
      channel: 'CLIPNEST7876',
      title,
      caption: `${title} #roblox #robloxstories #storytime`,
      videoUrl,
      scheduledAt,
      status: 'scheduled',
    }),
  });

  if (!res.ok) {
    throw new Error(`Schedule failed for ${file}: ${res.status} ${await res.text()}`);
  }

  fs.renameSync(fullPath, path.join(UPLOADED_DIR, file));
  console.log(`? Queued for ${scheduledAt} -> ${videoUrl}`);
}
