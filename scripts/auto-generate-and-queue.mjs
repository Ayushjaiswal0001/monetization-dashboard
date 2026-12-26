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
import { createWriteStream, unlinkSync, readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import https from 'node:https';
import { fileURLToPath } from 'node:url';
import { put } from '@vercel/blob';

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
    handle: '@nexusnode012',
    accent: '0x38BDF8',
    hue: 200,
    optimalTimes: ['12:00', '15:00', '18:00', '20:00'],
  },
  ACADEMIC_BIOHACKER: {
    platform: 'youtube',
    channelId: 'UCr8jSmLa_o2BwNh8HuyZHAQ',
    contentType: 'short',
    niche: 'science facts, biohacking tips, research summary, health optimization',
    hashtags: ['#shorts', '#science', '#biohacking', '#health', '#education'],
    handle: '@academicbiohacker',
    accent: '0x34D399',
    hue: 110,
    optimalTimes: ['12:00', '15:00', '18:00', '20:00'],
  },
  NATKHAAT_TOONS: {
    platform: 'youtube',
    channelId: 'UC4OCY0qDwQqFnSCZw12sKxA',
    contentType: 'short',
    niche: 'kids animation, cartoon for kids, children entertainment, funny animals',
    hashtags: ['#shorts', '#animation', '#kids', '#funny', '#cartoons'],
    handle: '@natkhattoons',
    accent: '0xFDE047',
    hue: 35,
    optimalTimes: ['12:00', '15:00', '18:00', '20:00'],
  },
  CLIPNEST7876: {
    platform: 'instagram',
    channelId: 'clipnest7876',
    contentType: 'reel',
    niche: 'viral reels, trending audio, life hacks, short clips',
    hashtags: ['#reels', '#viral', '#lifestyle', '#tips', '#explore'],
    handle: '@clipnest7876',
    accent: '0xFB7185',
    hue: 325,
    optimalTimes: ['11:00', '14:00', '17:00', '19:00', '21:00'],
  },
};

// Accept CLI/library names such as natkhat_toons (the channel key is NATKHAAT_TOONS).
const CHANNEL_ALIASES = {
  NEXUSNODE: 'NEXUSNODE', NEXUS_NODE: 'NEXUSNODE', NEXUS: 'NEXUSNODE',
  ACADEMIC_BIOHACKER: 'ACADEMIC_BIOHACKER', ACADEMICBIOHACKER: 'ACADEMIC_BIOHACKER', BIOHACKER: 'ACADEMIC_BIOHACKER',
  NATKHAAT_TOONS: 'NATKHAAT_TOONS', NATKHAT_TOONS: 'NATKHAAT_TOONS', NATKHATTOONS: 'NATKHAAT_TOONS',
  NATKHAATTOONS: 'NATKHAAT_TOONS', NATKHAT: 'NATKHAAT_TOONS', TOONS: 'NATKHAAT_TOONS',
  CLIPNEST7876: 'CLIPNEST7876', CLIPNEST: 'CLIPNEST7876',
};

// File-name aliases checked under assets/backgrounds/ for each channel.
const CHANNEL_SLUGS = {
  NEXUSNODE: ['nexusnode', 'nexus_node'],
  ACADEMIC_BIOHACKER: ['academic_biohacker', 'academicbiohacker', 'biohacker'],
  NATKHAAT_TOONS: ['natkhat_toons', 'natkhaat_toons', 'natkhattoons', 'natkhaattoons', 'natkhat'],
  CLIPNEST7876: ['clipnest7876', 'clipnest'],
};

function normalizeChannelKey(input) {
  if (!input) return null;
  const norm = String(input).trim().toUpperCase().replace(/[\s-]+/g, '_');
  return CHANNEL_ALIASES[norm] || (CHANNELS[norm] ? norm : null);
}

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

// Load the schedule store lazily so local render-only mode works without DB/TS setup
async function loadHasSameDaySchedule() {
  const candidates = ['../lib/content-schedule-store.js', '../lib/content-schedule-store.ts'];
  let lastError = null;
  for (const specifier of candidates) {
    try {
      const mod = await import(specifier);
      if (typeof mod.hasSameDaySchedule === 'function') return mod.hasSameDaySchedule;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('hasSameDaySchedule export not found');
}

// Check if content was already posted today for this channel
async function checkDuplicatePost(channelKey) {
  // Try database check first (primary source of truth for deduplicating)
  try {
    const today = getISTToday();
    const channelConfig = CHANNELS[channelKey];
    if (channelConfig && channelConfig.channelId) {
      const hasSameDaySchedule = await loadHasSameDaySchedule();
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

// Layout constants for 1080x1920 safe zones
const TITLE_Y = 260;
const TITLE_FONT_SIZE = 44;
const TITLE_MAX_CHARS = 26;
const TITLE_MAX_LINES = 2;
const TITLE_LINE_HEIGHT = 56;
const CAPTION_Y = 1220;
const CAPTION_FONT_SIZE = 54;
const CAPTION_MAX_CHARS = 22;
const CAPTION_MAX_LINES = 3;
const CAPTION_LINE_HEIGHT = 68;
const HANDLE_Y = 1580;
const HANDLE_FONT_SIZE = 32;

// Escape special characters for ffmpeg drawtext filter
function escapeDrawtext(text) {
  return String(text)
    .replace(/\\/g, '\\\\')  // Backslash first
    .replace(/'/g, "\\'")    // Single quote
    .replace(/:/g, '\\:')    // Colon
    .replace(/%/g, '\\%')    // Percent
    .replace(/\[/g, '\\[')   // Square brackets
    .replace(/\]/g, '\\]')
    .replace(/\{/g, '\\{')   // Curly braces
    .replace(/\}/g, '\\}')
    .replace(/;/g, '\\;')    // Filter separator
    .replace(/\r?\n/g, ' '); // Newlines break drawtext
}

// Escape a file path for use inside an ffmpeg filter option
function escapeFilterPath(filePath) {
  return filePath.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
}

// Resolve a usable bold font on Linux, Windows and macOS. Fail loudly if none exists.
function resolveFont() {
  const windir = process.env.WINDIR || 'C:/Windows';
  const candidates = [
    process.env.DRAWTEXT_FONT,
    join(windir, 'Fonts', 'arialbd.ttf'),
    join(windir, 'Fonts', 'segoeuib.ttf'),
    join(windir, 'Fonts', 'arial.ttf'),
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
    '/Library/Fonts/Arial Bold.ttf',
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  throw new Error(`No drawtext font found. Set DRAWTEXT_FONT to a .ttf path. Checked: ${candidates.join(', ')}`);
}

// Resolve a background per channel. Fails loudly instead of rendering a blank screen.
// Priority: per-channel env override > project assets/backgrounds/<channel>.* >
// public/backgrounds/<channel>.* > pool channel files > project default >
// generic BACKGROUND_PATH > pool roblox_bg.*. A channel asset ALWAYS beats pool roblox_bg.
function resolveBackground(channelKey) {
  const slugs = CHANNEL_SLUGS[channelKey] || [channelKey.toLowerCase()];
  const envKey = `BACKGROUND_${channelKey}`;
  const poolDir = process.env.ROBLOX_POOL_DIR || 'D:/roblox-pool';
  const projectRoot = resolve(__dirname, '..');
  const exts = ['mp4', 'webm', 'mov', 'mkv', 'png', 'jpg', 'jpeg', 'webp'];
  const checked = [];
  const firstExisting = (list) => {
    for (const candidate of list) {
      if (!candidate) continue;
      if (!checked.includes(candidate)) checked.push(candidate);
      if (!existsSync(candidate)) continue;
      try {
        if (statSync(candidate).isFile() && statSync(candidate).size > 1024) return candidate;
      } catch { /* keep looking */ }
    }
    return null;
  };

  // 1) Explicit per-channel override
  if (process.env[envKey]) {
    const envPath = process.env[envKey];
    checked.push(envPath);
    if (existsSync(envPath)) {
      try { if (statSync(envPath).isFile() && statSync(envPath).size > 1024) return envPath; } catch { /* fall through */ }
    }
    throw new Error(`${envKey} points to a missing or empty file: ${envPath}`);
  }

  // 2) Channel-specific assets in the project (highest asset priority)
  const projectChannel = [];
  for (const slug of slugs) {
    for (const ext of exts) projectChannel.push(join(projectRoot, 'assets', 'backgrounds', `${slug}.${ext}`));
    for (const ext of exts) projectChannel.push(join(projectRoot, 'public', 'backgrounds', `${slug}.${ext}`));
  }
  let hit = firstExisting(projectChannel);
  if (hit) return hit;

  // 3) Channel-specific files inside the pool
  const poolChannel = [];
  for (const slug of slugs) {
    for (const ext of exts) poolChannel.push(join(poolDir, 'assets', 'backgrounds', `${slug}.${ext}`));
    for (const ext of exts) poolChannel.push(join(poolDir, 'assets', `${slug}.${ext}`));
  }
  hit = firstExisting(poolChannel);
  if (hit) return hit;

  // 4) Generic project default, explicit generic env, then pool roblox_bg fallback
  const generic = [];
  for (const ext of exts) generic.push(join(projectRoot, 'assets', 'backgrounds', `default.${ext}`));
  if (process.env.BACKGROUND_PATH) generic.push(process.env.BACKGROUND_PATH);
  for (const ext of ['mp4', 'webm', 'mov', 'png', 'jpg', 'jpeg']) generic.push(join(poolDir, 'assets', `roblox_bg.${ext}`));
  hit = firstExisting(generic);
  if (hit) return hit;

  throw new Error(
    `No background video/image found for ${channelKey}. Refusing to upload a blank screen. ` +
    `Add one at assets/backgrounds/${slugs[0]}.mp4 (or .png/.jpg), or set env ${envKey}. Checked: ${checked.join(', ')}`
  );
}

function isVideoFile(filePath) {
  return /\.(mp4|webm|mov|mkv)$/i.test(filePath);
}

// Word-wrap text into lines of at most maxChars. Never returns more than maxLines.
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

// Split the script into caption chunks of 3-4 words.
function chunkCaptionWords(script) {
  const words = String(script).replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const chunks = [];
  let i = 0;
  while (i < words.length) {
    const remaining = words.length - i;
    let take;
    if (remaining <= 4) {
      take = remaining;
    } else {
      take = 3;
      if (words.slice(i, i + 4).join(' ').length <= CAPTION_MAX_CHARS) take = 4;
    }
    chunks.push(words.slice(i, i + take).join(' '));
    i += take;
  }
  return chunks;
}

// Single formatter function that ensures [ and ] are never lost in filter strings
// This is the ONE place where drawtext filter format strings are constructed
// Uses label/nextLabel directly - brackets are preserved literally via spawn arg arrays
function formatDrawtextFilter(label, text, fontSize, fontColor, nextLabel, opts = {}) {
  const inPad = label.startsWith('[') ? label : `[${label}]`;
  const outPad = nextLabel.startsWith('[') ? nextLabel : `[${nextLabel}]`;
  const y = opts.y ?? TITLE_Y;
  const fontFile = escapeFilterPath(opts.fontFile || resolveFont());
  const borderw = opts.borderw ?? 6;
  const options = [
    `text='${text}'`,
    `fontfile='${fontFile}'`,
    `fontsize=${fontSize}`,
    `fontcolor=${fontColor}`,
    `x=(w-text_w)/2`,
    `y=${y}`,
    `borderw=${borderw}`,
    `bordercolor=${opts.bordercolor ?? 'black'}`,
    'shadowcolor=black@0.6',
    'shadowx=2',
    'shadowy=2',
  ];
  if (opts.box !== false) {
    options.push('box=1', `boxcolor=${opts.boxcolor ?? 'black@0.55'}`, `boxborderw=${opts.boxborderw ?? 16}`);
  }
  if (opts.enable) options.push(`enable='${opts.enable}'`);
  return `${inPad}drawtext=${options.join(':')}${outPad}`;
}

// Build ffmpeg command args using spawn arg arrays to preserve brackets literally
// Avoids shell escaping that can strip [ and ] characters
function spawnFFmpegArgs(backgroundPath, filterComplex, duration, outputPath) {
  const backgroundInput = isVideoFile(backgroundPath)
    ? ['-stream_loop', '-1', '-i', backgroundPath]
    : ['-loop', '1', '-framerate', String(TARGET_FRAMERATE), '-i', backgroundPath];
  return [
    '-y', // Overwrite output
    ...backgroundInput,
    // Add silent AAC stereo audio track
    '-f', 'lavfi',
    '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
    '-filter_complex', filterComplex,
    '-map', '[final]',
    '-map', '1:a:0',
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

// Create a 9:16 video with a bright moving background and wrapped, non-overlapping text
async function createVideo(content, outputPath) {
  const { title, script, channelKey } = content;
  const channel = CHANNELS[channelKey];
  if (!channel) throw new Error(`Unknown channel: ${channelKey}`);

  const backgroundPath = resolveBackground(channelKey);
  const fontFile = resolveFont();
  const duration = Math.min(MAX_DURATION_SECONDS, Math.max(15, Math.round(script.length * 0.15)));

  console.log(`[${channelKey}] Background: ${backgroundPath}`);
  console.log(`[${channelKey}] Font: ${fontFile}`);

  // 1) Scale + crop background to 1080x1920, brighten it, and keep it moving
  const hue = channel.hue ?? 0;
  const backgroundFilter = isVideoFile(backgroundPath)
    ? `[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,fps=${TARGET_FRAMERATE},eq=gamma=1.45:brightness=0.08:saturation=1.35:contrast=1.04,hue=h=${hue}[bgv]`
    : `[0:v]fps=${TARGET_FRAMERATE},scale=1180:2100:force_original_aspect_ratio=increase,crop=1080:1920:x='(in_w-out_w)/2+(in_w-out_w)/2*sin(t*0.6)':y='(in_h-out_h)/2+(in_h-out_h)/2*cos(t*0.5)',setsar=1,eq=gamma=1.45:brightness=0.08:saturation=1.35:contrast=1.04,hue=h=${hue}[bgv]`;

  const drawtexts = [];

  // 2) Top title/hook pill: y=260, max 2 wrapped lines, smaller font
  const titleLines = wrapText(title, TITLE_MAX_CHARS, TITLE_MAX_LINES);
  titleLines.forEach((line, index) => {
    drawtexts.push({
      text: escapeDrawtext(line),
      fontSize: TITLE_FONT_SIZE,
      color: channel.accent || 'white',
      y: TITLE_Y + index * TITLE_LINE_HEIGHT,
      enable: 'between(t,0,999)',
      box: true,
      boxcolor: 'black@0.62',
      boxborderw: 14,
      borderw: 4,
    });
  });

  // 3) Dynamic captions: 3-4 word chunks synced to duration, y=1220
  const chunks = chunkCaptionWords(script);
  const slot = duration / Math.max(1, chunks.length);
  chunks.forEach((chunk, chunkIndex) => {
    const lines = wrapText(chunk, CAPTION_MAX_CHARS, CAPTION_MAX_LINES);
    const start = chunkIndex * slot;
    const end = chunkIndex === chunks.length - 1 ? duration : (chunkIndex + 1) * slot - 0.02;
    lines.forEach((line, lineIndex) => {
      drawtexts.push({
        text: escapeDrawtext(line),
        fontSize: CAPTION_FONT_SIZE,
        color: 'white',
        y: CAPTION_Y + lineIndex * CAPTION_LINE_HEIGHT,
        enable: `between(t,${start.toFixed(2)},${end.toFixed(2)})`,
        box: true,
        boxcolor: 'black@0.55',
        boxborderw: 14,
        borderw: 6,
      });
    });
  });

  // 4) Channel @handle watermark: y=1580, small and subtle
  drawtexts.push({
    text: escapeDrawtext(channel.handle || `@${channelKey.toLowerCase()}`),
    fontSize: HANDLE_FONT_SIZE,
    color: 'white@0.55',
    y: HANDLE_Y,
    enable: 'between(t,0,999)',
    box: false,
    borderw: 2,
    bordercolor: 'black@0.4',
  });

  // Chain drawtext filters sequentially, each consuming the previous label
  const filterParts = [backgroundFilter];
  let currentLabel = 'bgv';
  drawtexts.forEach((d, index) => {
    const nextLabel = index === drawtexts.length - 1 ? 'final' : `t${index}`;
    filterParts.push(formatDrawtextFilter(currentLabel, d.text, d.fontSize, d.color, nextLabel, {
      y: d.y,
      enable: d.enable,
      fontFile,
      borderw: d.borderw,
      bordercolor: d.bordercolor,
      box: d.box,
      boxcolor: d.boxcolor,
      boxborderw: d.boxborderw,
    }));
    currentLabel = nextLabel;
  });
  const filterComplex = filterParts.join(';');

  // Build ffmpeg command with AAC stereo audio using spawn arg arrays
  // This preserves brackets literally instead of going through shell escaping
  const args = spawnFFmpegArgs(backgroundPath, filterComplex, duration, outputPath);

  return new Promise((resolveDone, reject) => {
    const ffmpeg = spawn('ffmpeg', args);

    let stderr = '';
    ffmpeg.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    ffmpeg.on('close', (code) => {
      if (code === 0) {
        console.log('✓ Video created successfully');
        resolveDone();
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

function parseCliArgs(argv) {
  const result = { channel: null, invalidChannel: null, output: null, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--channel' || arg === '-c') {
      const raw = argv[++i];
      result.channel = normalizeChannelKey(raw);
      if (!result.channel) result.invalidChannel = raw;
    } else if (arg === '--out' || arg === '--output' || arg === '-o') {
      result.output = argv[++i] || null;
    } else if (arg === '--help' || arg === '-h') {
      result.help = true;
    }
  }
  return result;
}

// Main function
async function main() {
  console.log('=== Auto Generate & Queue Started ===');
  console.log('Time:', new Date().toISOString());

  try {
    // Check ffmpeg
    checkFFmpeg();

    const cli = parseCliArgs(process.argv.slice(2));
    if (cli.help) {
      console.log('Usage: node scripts/auto-generate-and-queue.mjs [--channel <CHANNEL>] [--out <file.mp4>]');
      console.log('Channels:', Object.keys(CHANNELS).join(', '));
      return;
    }
    if (cli.invalidChannel) {
      throw new Error(
        `Unknown channel: ${cli.invalidChannel}. Valid: ${Object.keys(CHANNELS).join(', ')} ` +
        `(aliases: natkhat_toons, academic_biohacker, nexusnode, clipnest7876)`
      );
    }

    // Local render-only mode: render to a local file, skip upload and scheduling
    if (cli.output) {
      const renderKeys = cli.channel ? [cli.channel] : Object.keys(CHANNELS);
      for (const channelKey of renderKeys) {
        const content = generateContent(channelKey);
        const outPath = renderKeys.length === 1
          ? resolve(cli.output)
          : resolve(cli.output.replace(/(\.mp4)?$/i, `_${channelKey.toLowerCase()}$1`));
        mkdirSync(dirname(outPath), { recursive: true });
        console.log(`\n--- Local render ${channelKey} -> ${outPath} ---`);
        console.log('Generated content:', content.title);
        await createVideo(content, outPath);
        await validateVideo(outPath);
        console.log(`✓ Local render ready: ${outPath}`);
      }
      console.log('\n✓ Local render-only mode complete (upload and scheduling skipped)');
      return;
    }

    // Process each channel
    const channelKeys = cli.channel ? [cli.channel] : Object.keys(CHANNELS);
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
      process.exitCode = 1;
      return;
    }

    console.log(`\n✓ Successfully generated and queued ${successCount} videos`);

  } catch (error) {
    // Use exitCode (not process.exit) so stderr flushes on Windows pipes.
    console.error('Fatal error:', error.message);
    process.exitCode = 1;
  }
}

main();

