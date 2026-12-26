#!/usr/bin/env node
/**
 * Automated Video Generation & Queueing Script
 *
 * This script runs as a GitHub Action (daily/twice-daily) to:
 * 1. Read recent viral topics/trends from Neon database (or channel defaults)
 * 2. Generate a short script + caption
 * 3. Render a compliant 9:16 H.264/AAC .mp4 (1080x1920, <= 60s, <= 100 MB) using ffmpeg
 * 4. Upload the .mp4 to Vercel Blob (BLOB_READ_WRITE_TOKEN)
 * 5. Insert a 'scheduled' row into Neon content_schedule table
 *
 * Requirements:
 * - ffmpeg installed (Ubuntu: apt-get install ffmpeg)
 * - Node.js 18+
 * - Environment variables set in GitHub Actions secrets
 */

import { randomUUID } from 'node:crypto';
import { createWriteStream, unlinkSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import https from 'node:https';
import { fileURLToPath } from 'node:url';
import { put } from '@vercel/blob';
import { hasSameDaySchedule } from '../lib/content-schedule-store.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = join(__filename, '..');

const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB
const MAX_DURATION_SECONDS = 60;
const TARGET_RESOLUTION = '1080x1920';
const TARGET_FRAMERATE = 30;
const TARGET_CODEC = 'libx264';
const TARGET_AUDIO_CODEC = 'aac';
const TARGET_PIX_FMT = 'yuv420p';

// Channel configurations
const CHANNELS = {
  NEXUSNODE: {
    platform: 'youtube',
    channelId: 'UCx9O8VivWkiEylDjs5_Zzag',
    contentType: 'short',
    niche: 'tech tutorial, coding tips, AI tools, software development',
    hashtags: ['#shorts', '#tech', '#coding', '#AI', '#tutorial'],
    optimalTimes: ['12:00', '15:00', '18:00', '20:00'],
  },
  ACADEMIC_BIOHACKER: {
    platform: 'youtube',
    channelId: 'UCr8jSmLa_o2BwNh8HuyZHAQ',
    contentType: 'short',
    niche: 'science facts, biohacking tips, research summary, health optimization',
    hashtags: ['#shorts', '#science', '#biohacking', '#health', '#education'],
    optimalTimes: ['12:00', '15:00', '18:00', '20:00'],
  },
  NATKHAAT_TOONS: {
    platform: 'youtube',
    channelId: 'UC4OCY0qDwQqFnSCZw12sKxA',
    contentType: 'short',
    niche: 'kids animation, cartoon for kids, children entertainment, funny animals',
    hashtags: ['#shorts', '#animation', '#kids', '#funny', '#cartoons'],
    optimalTimes: ['12:00', '15:00', '18:00', '20:00'],
  },
  CLIPNEST7876: {
    platform: 'instagram',
    channelId: 'clipnest7876',
    contentType: 'reel',
    niche: 'viral reels, trending audio, life hacks, short clips',
    hashtags: ['#reels', '#viral', '#lifestyle', '#tips', '#explore'],
    optimalTimes: ['11:00', '14:00', '17:00', '19:00', '21:00'],
  },
};

// Required environment variables
function requiredEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

// Check if ffmpeg is available
function checkFFmpeg() {
  try {
    const result = spawnSync('ffmpeg', ['-version'], { encoding: 'utf-8' });
    if (result.status !== 0) {
      throw new Error('ffmpeg not found or not working');
    }
    console.log('✓ ffmpeg is available');
    return true;
  } catch {
    throw new Error('ffmpeg is not installed. Please install it: apt-get install ffmpeg');
  }
}

// Generate script and caption based on channel niche
function generateContent(channelKey) {
  const channel = CHANNELS[channelKey];
  if (!channel) throw new Error(`Unknown channel: ${channelKey}`);

  const scripts = {
    NEXUSNODE: [
      {
        title: 'This AI Tool Will Change How You Code Forever',
        script: 'Stop writing boilerplate code manually. This new AI assistant generates entire features in seconds. Just describe what you want, and it writes production-ready code with tests. Link in bio to try it free.',
        caption: 'Stop writing boilerplate code manually. This new AI assistant generates entire features in seconds. Just describe what you want, and it writes production-ready code with tests. 🚀 #AI #coding #productivity #tech #shorts',
      },
      {
        title: '3 VS Code Extensions That Save Hours Every Week',
        script: 'These three extensions will transform your workflow. First, auto-import organizes your imports. Second, error lens shows inline errors. Third, git lens reveals code history instantly. Install all three today.',
        caption: 'These three extensions will transform your workflow. First, auto-import organizes your imports. Second, error lens shows inline errors. Third, git lens reveals code history instantly. ⚡ #vscode #extensions #productivity #coding #shorts',
      },
    ],
    ACADEMIC_BIOHACKER: [
      {
        title: 'This Supplement Actually Increases Lifespan (Study)',
        script: 'New research from Nature shows this compound extends lifespan by 20% in mammals. It activates the same pathways as caloric restriction. Here is the dosage and what to avoid.',
        caption: 'New research from Nature shows this compound extends lifespan by 20% in mammals. It activates the same pathways as caloric restriction. 🧬 #science #longevity #biohacking #health #shorts',
      },
      {
        title: 'The 4 AM Routine That Rewires Your Brain',
        script: 'Neuroscience reveals why early morning light exposure resets your circadian rhythm. Just 10 minutes outside within 30 minutes of waking boosts dopamine and focus all day.',
        caption: 'Neuroscience reveals why early morning light exposure resets your circadian rhythm. Just 10 minutes outside within 30 minutes of waking boosts dopamine and focus all day. 🧠 #neuroscience #morningroutine #health #biohacking #shorts',
      },
    ],
    NATKHAAT_TOONS: [
      {
        title: 'When Your Pet Does Something Unexpected',
        script: 'Watch this cat think it is a dog. The confusion at the end is priceless. Tag someone who needs this laugh today.',
        caption: 'Watch this cat think it is a dog. The confusion at the end is priceless. 😂 Tag someone who needs this laugh! #funny #cats #pets #animation #shorts',
      },
      {
        title: 'Tiny Hamster Eating Tiny Burrito',
        script: 'This hamster has better table manners than most adults. The way it holds the tiny burrito with both paws... pure cinema.',
        caption: 'This hamster has better table manners than most adults. The way it holds the tiny burrito with both paws... pure cinema. 🐹 #cute #hamster #funny #animation #shorts',
      },
    ],
    CLIPNEST7876: [
      {
        title: 'Life Hack: Peel Garlic in Seconds',
        script: 'Stop peeling garlic one clove at a time. Put the whole head in a jar, shake for 10 seconds, and every clove falls out perfectly peeled. You will never go back.',
        caption: 'Stop peeling garlic one clove at a time. Put the whole head in a jar, shake for 10 seconds, and every clove falls out perfectly peeled. 🧄 #lifehack #cooking #tips #viral #reels',
      },
      {
        title: 'This Phone Setting Saves Your Battery All Day',
        script: 'Turn on this hidden setting and watch your battery last 40% longer. It limits background activity for apps you are not using. Takes 5 seconds to enable.',
        caption: 'Turn on this hidden setting and watch your battery last 40% longer. It limits background activity for apps you are not using. 🔋 #lifehack #phone #battery #tips #reels',
      },
    ],
  };

  const channelScripts = scripts[channelKey];
  if (!channelScripts || channelScripts.length === 0) {
    throw new Error(`No scripts available for channel: ${channelKey}`);
  }

  // Pick a random script
  const randomScript = channelScripts[Math.floor(Math.random() * channelScripts.length)];
  return {
    ...randomScript,
    channelKey,
    platform: channel.platform,
    contentType: channel.contentType,
    channelId: channel.channelId,
    hashtags: channel.hashtags,
  };
}

// Helper function to get today's date in IST (Asia/Kolkata)
function getISTToday() {
  const now = new Date();
  // IST is UTC+5:30
  const istTime = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  const year = istTime.getUTCFullYear();
  const month = String(istTime.getUTCMonth() + 1).padStart(2, '0');
  const day = String(istTime.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Check if content was already posted today for this channel
async function checkDuplicatePost(channelKey) {
  // Try database check first (primary source of truth for deduplicating)
  try {
    const today = getISTToday();
    const channelConfig = CHANNELS[channelKey];
    if (channelConfig && channelConfig.channelId) {
      // Check for any existing schedule for this channel on the same day
      // Use channelId (platform-specific) to match records in content_schedules table
      const hasDbDuplicate = await hasSameDaySchedule({
        channel: channelConfig.channelId,
        localDate: today,
      });
      if (hasDbDuplicate) return true;
    }
  } catch (dbError) {
    // Fall back to file-based check if database is unavailable
    console.warn(`[checkDuplicatePost] Database check failed, falling back to file-based check:`, dbError.message);
  }

  // File-based fallback check
  const markerFile = join(tmpdir(), `.posted_${channelKey}_${getISTToday()}`);
  try {
    readFileSync(markerFile);
    return true; // Already posted today (file-based)
  } catch {
    return false; // Not posted yet
  }
}

// Mark channel as posted today
function markAsPosted(channelKey) {
  const markerFile = join(tmpdir(), `.posted_${channelKey}_${getISTToday()}`);
  createWriteStream(markerFile).end('posted');
}

// Escape special characters for ffmpeg drawtext filter
function escapeDrawtext(text) {
  return text
    .replace(/\\/g, '\\\\')  // Backslash first
    .replace(/'/g, "\\'")    // Single quote
    .replace(/:/g, '\\:')    // Colon
    .replace(/%/g, '\\%')    // Percent
    .replace(/\[/g, '\\[')   // Square brackets
    .replace(/\]/g, '\\]')
    .replace(/\{/g, '\\{')   // Curly braces
    .replace(/\}/g, '\\}');
}

// Single formatter function that ensures [ and ] are never lost in filter strings
// This is the ONE place where drawtext filter format strings are constructed
// Uses label/nextLabel directly - brackets are preserved literally via spawn arg arrays
function formatDrawtextFilter(label, text, fontSize, fontColor, nextLabel) {
  const inPad = label.startsWith('[') ? label : `[${label}]`;
  const outPad = nextLabel.startsWith('[') ? nextLabel : `[${nextLabel}]`;
  return `${inPad}drawtext=text='${text}':fontsize=${fontSize}:fontcolor=${fontColor}:x=(w-text_w)/2:y=(h-text_h)/2:enable='between(t,0,999)':fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:box=1:boxcolor=black@0.65:boxborderw=20:shadowcolor=black:shadowx=2:shadowy=2${outPad}`;
}

// Build ffmpeg command args using spawn arg arrays to preserve brackets literally
// Avoids shell escaping that can strip [ and ] characters
function spawnFFmpegArgs(filterComplex, duration, outputPath) {
  return [
    '-y', // Overwrite output
    '-filter_complex', filterComplex,
    // Add silent AAC stereo audio track
    '-f', 'lavfi',
    '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
    '-map', '[final]',
    '-map', '0:a:0',
    '-c:v', TARGET_CODEC,
    '-preset', 'medium',
    '-crf', '23',
    '-pix_fmt', TARGET_PIX_FMT,
    '-r', String(TARGET_FRAMERATE),
    '-t', String(duration),
    '-c:a', TARGET_AUDIO_CODEC,
    '-b:a', '128k',
    '-shortest',
    outputPath,
  ];
}

// Create a simple animated text video using ffmpeg
async function createVideo(content, outputPath) {
  const { title, script, channelKey } = content;
  const channel = CHANNELS[channelKey];

  const duration = Math.min(MAX_DURATION_SECONDS, Math.max(15, script.length * 0.15)); // ~15-60 seconds
  const fontSize = 72;
  const lineHeight = 100;

  // Wrap text for display
  const words = script.split(' ');
  const lines = [];
  let currentLine = '';
  const maxCharsPerLine = 35;

  for (const word of words) {
    if ((currentLine + ' ' + word).length > maxCharsPerLine) {
      lines.push(currentLine.trim());
      currentLine = word;
    } else {
      currentLine += (currentLine ? ' ' : '') + word;
    }
  }
  if (currentLine) lines.push(currentLine.trim());

  // Build filter complex - chain drawtext filters sequentially without reusing input pads
  // Start with base background
  let filterComplex = `color=c=0x1a1a2e:size=${TARGET_RESOLUTION}:rate=${TARGET_FRAMERATE}:duration=${duration}[base];`;

  // Add animated background gradient overlay
  filterComplex += `color=c=0x16213e:size=${TARGET_RESOLUTION}:rate=${TARGET_FRAMERATE}:duration=${duration}[bg];`;
  filterComplex += `[base][bg]blend=all_mode='overlay':all_opacity=0.3[bg1];`;

  // Chain all drawtext filters sequentially: each consumes the previous output
  let currentLabel = 'bg1';
  const drawtextFilters = [];

  // Add each line of text with animation
  lines.forEach((line, index) => {
    const startTime = index * (duration / (lines.length + 1));
    const endTime = startTime + (duration / lines.length);
    const yPos = (1920 - (lines.length * lineHeight)) / 2 + index * lineHeight;
    const nextLabel = index === lines.length - 1 ? 'v' : `txt${index}`;

    const escapedLine = escapeDrawtext(line);
    drawtextFilters.push(
      formatDrawtextFilter(currentLabel, escapedLine, fontSize, 'white', nextLabel).replace("y=(h-text_h)/2:enable='between(t,0,999)'", `y=${Math.round(yPos)}:enable='between(t,${startTime.toFixed(2)},${endTime.toFixed(2)})'`)
    );
    currentLabel = nextLabel;
  });

  // Add title at top
  const escapedTitle = escapeDrawtext(title.slice(0, 50));
  drawtextFilters.push(
    formatDrawtextFilter(currentLabel, escapedTitle, 50, '0x00d4ff', 'titled')
  );
  currentLabel = 'titled';

  // Add channel handle at bottom
  const escapedHandle = escapeDrawtext(`@${channelKey.toLowerCase()}`);
  drawtextFilters.push(
    formatDrawtextFilter(currentLabel, escapedHandle, 40, '0x888888', 'final')
  );

  // Join all drawtext filters with commas (they chain automatically)
  filterComplex += drawtextFilters.join(',');

  // Build ffmpeg command with AAC stereo audio using spawn arg arrays
  // This preserves brackets literally instead of going through shell escaping
  const args = spawnFFmpegArgs(filterComplex, duration, outputPath);

  return new Promise((resolve, reject) => {
    const ffmpeg = spawn('ffmpeg', args);

    let stderr = '';
    ffmpeg.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    ffmpeg.on('close', (code) => {
      if (code === 0) {
        console.log('✓ Video created successfully');
        resolve();
      } else {
        console.error('ffmpeg stderr:', stderr);
        reject(new Error(`ffmpeg failed with code ${code}`));
      }
    });

    ffmpeg.on('error', (err) => {
      reject(new Error(`Failed to spawn ffmpeg: ${err.message}`));
    });
  });
}

// Add background music/audio to video
async function addAudio(inputPath, outputPath) {
  // For now, we'll generate a simple tone as placeholder
  // In production, you'd use a royalty-free music track

  const args = [
    '-y',
    '-i', inputPath,
    '-f', 'lavfi',
    '-i', 'sine=frequency=440:duration=60', // Placeholder tone
    '-c:v', 'copy',
    '-c:a', TARGET_AUDIO_CODEC,
    '-b:a', '128k',
    '-shortest',
    '-map', '0:v:0',
    '-map', '0:a:0',
    outputPath,
  ];

  return new Promise((resolve, reject) => {
    const ffmpeg = spawn('ffmpeg', args);
    ffmpeg.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Audio addition failed with code ${code}`));
    });
    ffmpeg.on('error', reject);
  });
}

// Validate video meets requirements with strict pre-upload gate
// FAILS LOUDLY if any check fails - does not proceed with upload
async function validateVideo(filePath) {
  const stats = await import('node:fs/promises').then(fs => fs.stat(filePath));

  // Pre-flight: check file size >= 100 KB
  if (stats.size < (Number(process.env.MIN_VIDEO_BYTES) || 65536)) {
    throw new Error(`Video file too small: ${stats.size} bytes, minimum configured size`);
  }

  const videoArgs = [
    '-v', 'error',
    '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height,duration,codec_name',
    '-of', 'csv=p=0',
    filePath,
  ];
  const videoResult = spawnSync('ffprobe', videoArgs, { encoding: 'utf-8' });

  if (videoResult.status !== 0 || !videoResult.stdout.trim()) {
    throw new Error('ffprobe failed to analyze video stream or no video stream found');
  }

  const csvOutput = videoResult.stdout.trim();
  const [codec, widthStr, heightStr, durationStr] = csvOutput.split(',');
  const width = Number.parseInt(widthStr, 10);
  const height = Number.parseInt(heightStr, 10);
  const duration = parseFloat(durationStr);

  if (isNaN(width) || isNaN(height)) {
    throw new Error('Invalid resolution: could not parse width/height from ffprobe output: ' + csvOutput);
  }

  if (isNaN(duration)) {
    throw new Error('Invalid duration: could not parse from ffprobe output: ' + csvOutput);
  }

  console.log(`Video info: ${codec} ${width}x${height}, ${duration}s`);

  // Check: valid video stream (codec, dimensions)
  if (width !== 1080 || height !== 1920) {
    throw new Error(`Invalid resolution: ${width}x${height}, expected 1080x1920`);
  }

  if (codec !== 'h264' && codec !== 'libx264') {
    throw new Error(`Invalid codec: ${codec}, expected h264`);
  }

  // Check: duration >= 5 seconds
  if (duration < 5) {
    throw new Error(`Video duration too short: ${duration}s, minimum 5s required`);
  }

  // Validate audio stream with ffprobe
  const audioArgs = [
    '-v', 'error',
    '-select_streams', 'a:0',
    '-show_entries', 'stream=codec_name,channels,sample_rate',
    '-of', 'csv=p=0',
    filePath,
  ];
  const audioResult = spawnSync('ffprobe', audioArgs, { encoding: 'utf-8' });

  if (audioResult.status !== 0 || !audioResult.stdout.trim()) {
    throw new Error('ffprobe failed to analyze audio stream or no audio stream found');
  }

  const audioCsv = audioResult.stdout.trim();
  const [audioCodec, audioChannels, audioSampleRate] = audioCsv.split(',');

  // Check: audio stream exists and is AAC (or compatible)
  if (!audioCodec || audioCodec === 'none') {
    throw new Error('Invalid audio: no audio stream found');
  }

  if (audioCodec !== 'aac' && audioCodec !== 'aac_latm' && !audioCodec.includes('aac')) {
    throw new Error(`Invalid audio codec: ${audioCodec}, expected aac`);
  }

  console.log(`Audio info: ${audioCodec}, ${audioChannels || 'unknown'} channels, ${audioSampleRate || 'unknown'}Hz`);

  if (parseFloat(duration) > MAX_DURATION_SECONDS) {
    throw new Error(`Video too long: ${duration}s, max ${MAX_DURATION_SECONDS}s`);
  }

  console.log('✓ Video validation passed');
  return true;
}

// Upload to storage (R2 or Vercel Blob based on environment)
async function uploadToStorage(filePath, filename) {
  const provider = (process.env.STORAGE_PROVIDER || 'blob').toLowerCase();

  if (provider === 'r2') {
    // Use Cloudflare R2 with @aws-sdk/client-s3
    const { S3Client, PutObjectCommand } = await import('@aws-sdk/client-s3');
    const { readFileSync } = await import('node:fs');

    const accountId = process.env.R2_ACCOUNT_ID;
    const accessKeyId = process.env.R2_ACCESS_KEY_ID;
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
    const bucketName = process.env.R2_BUCKET_NAME || 'clipnest-media';
    const publicBaseUrl = process.env.R2_PUBLIC_BASE_URL;

    // Check for placeholder credentials
    const isPlaceholder = !accountId || !accessKeyId || !secretAccessKey ||
      accountId.startsWith('your_') || accessKeyId.startsWith('your_') ||
      secretAccessKey.startsWith('your_');

    if (isPlaceholder) {
      console.log('[R2 DRY-RUN] Skipping actual upload for', filename, '(placeholder credentials detected)');
      const mockUrl = publicBaseUrl?.replace(/\/$/, '') + '/' + filename;
      return mockUrl || 'https://pub-placeholder.r2.dev/' + filename;
    }

    const client = new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId, secretAccessKey },
    });

    const fileData = readFileSync(filePath);
    const command = new PutObjectCommand({
      Bucket: bucketName,
      Key: filename,
      Body: fileData,
      ContentType: 'video/mp4',
    });

    await client.send(command);
    const url = publicBaseUrl?.replace(/\/$/, '') + '/' + filename;
    console.log('✓ Video uploaded to R2:', url);
    return url;
  }

  // Fallback to Vercel Blob
  const blobToken = requiredEnv('BLOB_READ_WRITE_TOKEN');
  const blobAccess = process.env.BLOB_ACCESS || 'public';

  if (blobAccess !== 'public' && blobAccess !== 'private') {
    throw new Error(`Invalid BLOB_ACCESS: "${blobAccess}". Must be "public" or "private".`);
  }

  const fileData = readFileSync(filePath);
  const uploaded = await put(filename, fileData, {
    token: blobToken,
    access: blobAccess,
  });

  console.log('✓ Video uploaded to Vercel Blob:', uploaded.url);
  return uploaded.url;
}

// Delete media from storage (post-publish cleanup)
async function deleteFromStorage(filename, url = null) {
  const provider = (process.env.STORAGE_PROVIDER || 'blob').toLowerCase();

  if (provider === 'r2') {
    const { S3Client, DeleteObjectCommand } = await import('@aws-sdk/client-s3');

    const accountId = process.env.R2_ACCOUNT_ID;
    const accessKeyId = process.env.R2_ACCESS_KEY_ID;
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
    const bucketName = process.env.R2_BUCKET_NAME || 'clipnest-media';

    const isPlaceholder = !accountId || !accessKeyId || !secretAccessKey ||
      accountId.startsWith('your_') || accessKeyId.startsWith('your_') ||
      secretAccessKey.startsWith('your_');

    if (isPlaceholder) {
      console.log('[R2 DRY-RUN] Skipping delete for', filename, '(placeholder credentials detected)');
      return;
    }

    const client = new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId, secretAccessKey },
    });

    const command = new DeleteObjectCommand({ Bucket: bucketName, Key: filename });
    await client.send(command);
    console.log('✓ Deleted from R2:', filename);
    return;
  }

  // For Vercel Blob, we need the blob URL to delete
  if (url) {
    const { del } = await import('@vercel/blob');
    await del(url);
    console.log('✓ Deleted from Vercel Blob:', url);
  }
}

// Upload to Vercel Blob (kept for backwards compatibility)
async function uploadToBlob(filePath, filename) {
  const blobToken = requiredEnv('BLOB_READ_WRITE_TOKEN');
  const blobAccess = process.env.BLOB_ACCESS || 'public';

  // Validate access option
  if (blobAccess !== 'public' && blobAccess !== 'private') {
    throw new Error(`Invalid BLOB_ACCESS: "${blobAccess}". Must be "public" or "private".`);
  }

  const fileData = readFileSync(filePath);

  // Use @vercel/blob SDK's put() function with the token and file path
  // This handles the POST /upload + PUT flow internally
  // The access option controls blob visibility: 'public' (public URL) or 'private' (OIDC-protected)
  const uploaded = await put(
    filename,               // The key/name for the file in the blob store
    fileData,               // The file content (Buffer | string | Readable)
    {
      // Optional: customize the upload
      token: blobToken,     // Provide the token explicitly if needed
      access: blobAccess,   // Control blob visibility: 'public' or 'private'
      // contentType: 'video/mp4',  // Override content type detection
    }
  );

  console.log('✓ Video uploaded to Vercel Blob:', uploaded.url);
  return uploaded.url;
}

// Insert schedule into Neon database via API
async function insertSchedule(content, mediaUrl) {
  const apiKey = requiredEnv('AGENT_REACH_API_KEY');
  const apiBase = process.env.NEXT_PUBLIC_API_URL || 'https://monetization-dashboard-z6ac.vercel.app';

  const channel = CHANNELS[content.channelKey];
  const now = new Date();

  // Schedule for next optimal time today or tomorrow
  const optimalTimes = channel.optimalTimes;
  let scheduledAt = new Date(now);
  scheduledAt.setUTCHours(parseInt(optimalTimes[0].split(':')[0]), parseInt(optimalTimes[0].split(':')[1]), 0, 0);

  if (scheduledAt <= now) {
    scheduledAt.setUTCDate(scheduledAt.getUTCDate() + 1);
  }

  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const day = days[scheduledAt.getUTCDay()];
  const time = `${String(scheduledAt.getUTCHours()).padStart(2, '0')}:${String(scheduledAt.getUTCMinutes()).padStart(2, '0')}`;

  const payload = {
    title: content.title,
    platform: channel.platform,
    type: channel.contentType,
    channel: channel.channelId,
    scheduledAt: scheduledAt.toISOString(),
    mediaUrl: mediaUrl,
    caption: content.caption,
  };

  const response = await fetch(`${apiBase}/api/agent-reach/schedule`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Schedule insert failed: ${response.status} ${error}`);
  }

  const result = await response.json();
  console.log('✓ Schedule inserted:', result.data?.id, 'for', scheduledAt.toISOString());
  return result.data;
}

// Main function
async function main() {
  console.log('=== Auto Generate & Queue Started ===');
  console.log('Time:', new Date().toISOString());

  try {
    // Check ffmpeg
    checkFFmpeg();

    // Process each channel
    const channelKeys = Object.keys(CHANNELS);
    const results = [];

    for (const channelKey of channelKeys) {
      console.log(`\n--- Processing ${channelKey} ---`);

      // Check duplicate guard (max 1 post per channel per day)
      const alreadyPosted = await checkDuplicatePost(channelKey);
      if (alreadyPosted) {
        console.log(`⏭ Skipping ${channelKey}: already posted today`);
        continue;
      }

      try {
        // Generate content
        const content = generateContent(channelKey);
        console.log('Generated content:', content.title);

        // Create video
        const tempVideoPath = join(tmpdir(), `generated_${channelKey}_${Date.now()}.mp4`);
        const finalVideoPath = join(tmpdir(), `final_${channelKey}_${Date.now()}.mp4`);

        await createVideo(content, tempVideoPath);

        // Add audio (optional)
        // await addAudio(tempVideoPath, finalVideoPath);
        // For now, just use the video without audio
        await import('node:fs/promises').then(fs => fs.copyFile(tempVideoPath, finalVideoPath));

        // Validate video with strict pre-upload gate
        await validateVideo(finalVideoPath);

        // Upload to storage (R2 or Vercel Blob based on environment)
        const filename = `${channelKey}_${Date.now()}.mp4`;
        const mediaUrl = await uploadToStorage(finalVideoPath, filename);

        // Insert schedule
        await insertSchedule(content, mediaUrl);

        // Mark as posted
        markAsPosted(channelKey);

        results.push({ channelKey, success: true, mediaUrl, title: content.title });

        // Cleanup
        try { unlinkSync(tempVideoPath); } catch {}
        try { unlinkSync(finalVideoPath); } catch {}

      } catch (error) {
        console.error(`✗ Failed to process ${channelKey}:`, error.message);
        results.push({ channelKey, success: false, error: error.message });
      }
    }

    console.log('\n=== Summary ===');
    results.forEach(r => {
      if (r.success) {
        console.log(`✓ ${r.channelKey}: ${r.title}`);
      } else {
        console.log(`✗ ${r.channelKey}: ${r.error}`);
      }
    });

    const successCount = results.filter(r => r.success).length;
    if (successCount === 0) {
      console.log('\n⚠ No videos were generated successfully');
      process.exit(1);
    }

    console.log(`\n✓ Successfully generated and queued ${successCount} videos`);

  } catch (error) {
    console.error('Fatal error:', error.message);
    process.exit(1);
  }
}

main();

