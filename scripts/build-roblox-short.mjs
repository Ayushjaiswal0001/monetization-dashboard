#!/usr/bin/env node
/**
 * Build a Roblox Story Shorts/Reels video
 *
 * Usage:
 *   node scripts/build-roblox-short.mjs --channel natkhat-toons --story '{"hook":"...","beats":[...],"title":"...","tags":[...]}' [--dry-run]
 *
 * Accepts story JSON with:
 *   - hook: hook text for the video
 *   - beats[]: array of {text, mood} objects
 *   - title: video title
 *   - tags: array of tags
 */

import { spawn, spawnSync } from 'node:child_process';
import { createWriteStream, readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load the schedule store lazily so local rendering works without DB/TS setup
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

// Configuration
const CHANNELS = {
  natkhat_toons: {
    channel: 'natkhat-toons',
    platform: 'youtube',
    contentType: 'short',
    language: 'hindi',
    ttsModel: 'hi', // Piper TTS Hindi model
    defaultVoice: 'hi-IN- KrishnaNeural', // Fallback
    hashtags: ['#shorts', '#animation', '#kids', '#funny', '#cartoons', '#hindi']
  },
  clipnest: {
    channel: 'clipnest',
    platform: 'instagram',
    contentType: 'reel',
    language: 'english',
    ttsModel: 'en', // Piper TTS English model
    defaultVoice: 'en-US-AriaNeural',
    hashtags: ['#reels', '#viral', '#lifestyle', '#shorts']
  }
};

const ROBLOX_POOL_DIR = 'D:\\roblox-pool';
const DEFAULT_FPS = 30;
const DEFAULT_RESOLUTION = { width: 1080, height: 1920 };
const MAX_DURATION = 60; // seconds

// Default BGM path for 40% background music
const DEFAULT_BGM_PATH = 'D:\\roblox-pool\\assets\\bgm.mp3';
const BGM_VOLUME = 0.4;

/**
 * Parse command line arguments
 */
function parseArgs(args) {
  const result = {
    channel: null,
    story: null,
    dryRun: false,
    help: false,
    bgm: null
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    switch (arg) {
      case '--channel':
      case '-c':
        result.channel = args[++i];
        break;
      case '--story':
      case '-s':
        result.story = JSON.parse(args[++i]);
        break;
      case '--story-file':
      case '-f':
        result.story = JSON.parse(readFileSync(args[++i], 'utf8'));
        break;
      case '--bgm':
        result.bgm = args[++i];
        break;
      case '--dry-run':
        result.dryRun = true;
        break;
      case '--help':
      case '-h':
        result.help = true;
        break;
    }
  }

  return result;
}

/**
 * Display help message
 */
function showHelp() {
  console.log(`
Usage: node scripts/build-roblox-short.mjs --channel <channel> --story <json> [--dry-run] [--bgm <path>]

Options:
  --channel, -c      Channel name: 'natkhat-toons' or 'clipnest'
  --story, -s        Story JSON string or --story-file/-f path to JSON file
  --bgm, -b          Optional BGM path (default: D:\roblox-pool\assets\bgm.mp3 if exists)
  --dry-run          Run without ffmpeg/tts, just output files
  --help, -h         Show this help

Story JSON format:
  {
    "hook": "The hook text to display",
    "beats": [
      {"text": "Beat 1 text", "mood": "happy"},
      {"text": "Beat 2 text", "mood": "surprised"},
      {"text": "Beat 3 text", "mood": "sad"}
    ],
    "title": "Video title",
    "tags": ["tag1", "tag2"]
  }

Examples:
  # Dry run with inline JSON
  node scripts/build-roblox-short.mjs --channel natkhat-toons --story '{"hook":"Test hook","beats":[{"text":"Hello","mood":"happy"}],"title":"Test","tags":["test"]}' --dry-run

  # From file with default BGM (40% volume, looped)
  node scripts/build-roblox-short.mjs --channel clipnest --story-file queue/manifests/clipnest-0001.json

  # With custom BGM
  node scripts/build-roblox-short.mjs --channel natkhat-toons --story-file queue/manifests/natkhat-0001.json --bgm D:\roblox-pool\assets\custom-bgm.mp3
`);
}

/**
 * Get available clips for a given mood
 */
function getAvailableClips(mood) {
  const moodDirs = {
    happy: 'mood/happy',
    surprised: 'mood/surprised',
    sad: 'mood/sad',
    excited: 'mood/excited',
    calm: 'mood/calm',
    neutral: ''
  };

  const clipDir = join(ROBLOX_POOL_DIR, moodDirs[mood] || '');

  if (!existsSync(clipDir)) {
    return [];
  }

  try {
    return readdirSync(clipDir)
      .filter((name) => /\.(mp4|mov)$/i.test(name))
      .map((name) => join(clipDir, name));
  } catch {
    return [];
  }
}

/**
 * Get BGM path if available
 */
function getBgmPath(customBgm = null) {
  const bgmPath = customBgm || DEFAULT_BGM_PATH;
  if (existsSync(bgmPath)) {
    return bgmPath;
  }
  return null;
}

/**
 * Get a non-repeating clip from mood directory, or fallback to background
 */
function selectClip(mood, usedClips = new Set()) {
  // Try to find a clip in the mood directory
  const moodClips = getAvailableClips(mood);
  const availableMoodClips = moodClips.filter(c => !usedClips.has(c));

  if (availableMoodClips.length > 0) {
    const selected = availableMoodClips[0];
    usedClips.add(selected);
    return selected;
  }

  // Fallback: channel asset in the project always beats the shared pool background
  const channelBgs = [
    process.env.BACKGROUND_CLIPNEST7876,
    join(process.cwd(), 'assets', 'backgrounds', 'clipnest7876.mp4'),
    join(process.cwd(), 'assets', 'backgrounds', 'clipnest.mp4'),
  ].filter(Boolean);
  for (const candidate of channelBgs) {
    if (existsSync(candidate) && statSync(candidate).size > 1024) return candidate;
  }
  const bgPath = join(ROBLOX_POOL_DIR, 'assets', 'roblox_bg.mp4');
  return bgPath;
}

/**
 * Escape text for ffmpeg drawtext filter
 */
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

// Word-wrap text into lines of at most maxChars, capped to maxLines.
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

/**
 * Generate TTS audio using Piper TTS
 * Returns path to generated audio file, or null if dry-run or TTS not available
 */
async function generateTtsAudio(text, language, outputPath, dryRun = false) {
  if (dryRun) {
    console.log('[DRY RUN] Would generate TTS for:', text.substring(0, 50));
    return null;
  }

  // Try to use Piper TTS if available
  const piperBinary = process.env.PIPER_BINARY || 'piper';
  const modelPath = process.env.PIPER_HINDI_MODEL || 'models/hi/hi-IN_ChristineNeural.onnx';
  const defaultModel = language === 'hindi' ? 'hi' : 'en';

  try {
    // Check if piper is available
    const checkResult = spawnSync(piperBinary, ['--version'], { encoding: 'utf8' });
    if (checkResult.status !== 0) {
      console.log('[TTS] Piper TTS not available, skipping audio generation');
      return null;
    }

    const modelArg = process.env[`PIPER_${defaultModel.toUpperCase()}_MODEL`] ||
                      (defaultModel === 'hi' ? 'hi' : 'en');

    // Generate audio
    const result = spawnSync(piperBinary, [
      '--model', modelArg,
      '--output_file', outputPath,
      text
    ], { encoding: 'utf8' });

    if (result.status === 0 && existsSync(outputPath)) {
      console.log('[TTS] Generated audio:', outputPath);
      return outputPath;
    }

    console.log('[TTS] Audio generation failed or timed out, continuing with visuals only');
    return null;

  } catch (e) {
    console.log('[TTS] Not available or error:', e.message);
    return null;
  }
}

/**
 * Build the composite video using FFmpeg
 * Duration is based on text length (roughly 2-3 words per second)
 */
async function buildVideo(mp4Path, audioPath, outputPath, text, dryRun = false, duration = 15, bgmPath = null, handle = '@clipnest7876') {
  if (dryRun) {
    console.log('[DRY RUN] Would run FFmpeg composite for:', outputPath);
    console.log('[DRY RUN] Text overlay:', text);
    console.log('[DRY RUN] Duration:', duration, 'seconds');
    console.log('[DRY RUN] Audio source:', audioPath ? audioPath : 'none (silent)');
    console.log('[DRY RUN] BGM source:', bgmPath || 'none');
    return;
  }

  // Fail loudly instead of rendering a blank screen if the clip/background is missing
  if (!mp4Path || !existsSync(mp4Path) || statSync(mp4Path).size <= 1024) {
    throw new Error(`[FFmpeg] Background/clip not found or empty: ${mp4Path}. Refusing to render a blank screen.`);
  }

  // Wrapped top title pill (y=260, max 2 lines) + subtle @handle (y=1580)
  const fontFile = resolveFont();
  const escapedFont = escapeFilterPath(fontFile);
  const titleLines = wrapText(text, 26, 2);
  const drawtextFilters = titleLines.map((line, index) => {
    const escapedLine = escapeDrawtext(line);
    const y = 260 + index * 56;
    return `drawtext=text='${escapedLine}':fontfile='${escapedFont}':fontsize=44:fontcolor=white:x=(w-text_w)/2:y=${y}:borderw=4:bordercolor=black:box=1:boxcolor=black@0.62:boxborderw=14:shadowcolor=black:shadowx=2:shadowy=2`;
  });
  drawtextFilters.push(
    `drawtext=text='${escapeDrawtext(handle)}':fontfile='${escapedFont}':fontsize=32:fontcolor=white@0.55:x=(w-text_w)/2:y=1580:borderw=2:bordercolor=black@0.4`
  );
  const drawtextFilter = drawtextFilters.join(',');

  // Build the filter complex with optional BGM
  let args;

  // Check if BGM path exists
  const actualBgmPath = bgmPath && existsSync(bgmPath) ? bgmPath : null;

  if (audioPath && existsSync(audioPath)) {
    // With audio and/or BGM - use -t to limit duration and -shortest to stop at first stream end
    if (actualBgmPath) {
      // With BGM and TTS - mix 2 inputs: audio + BGM, loop BGM, amix with dropout
      args = [
        '-y',
        '-i', mp4Path,
        '-i', audioPath,
        '-stream_loop', '-1',  // Loop BGM indefinitely
        '-i', actualBgmPath,
        '-t', String(duration),
        '-vf', `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,${drawtextFilter}`,
        '-af', `amix=inputs=2:duration=first:dropout_transition=2`,
        '-c:v', 'libx264',
        '-preset', 'veryfast',
        '-crf', '23',
        '-threads', '2',
        '-pix_fmt', 'yuv420p',
        '-c:a', 'aac',
        '-b:a', '128k',
        '-shortest',
        '-movflags', '+faststart',
        outputPath
      ];
    } else {
      // With TTS only - no BGM
      args = [
        '-y',
        '-i', mp4Path,
        '-i', audioPath,
        '-t', String(duration),
        '-vf', `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,${drawtextFilter}`,
        '-c:v', 'libx264',
        '-preset', 'veryfast',
        '-crf', '23',
        '-threads', '2',
        '-pix_fmt', 'yuv420p',
        '-c:a', 'aac',
        '-b:a', '128k',
        '-shortest',
        '-movflags', '+faststart',
        outputPath
      ];
    }
  } else if (actualBgmPath) {
    // BGM only, no TTS - loop BGM with stream_loop
    args = [
      '-y',
      '-i', mp4Path,
      '-stream_loop', '-1',  // Loop BGM indefinitely
      '-i', actualBgmPath,
      '-t', String(duration),
      '-vf', `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,${drawtextFilter}`,
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '23',
      '-threads', '2',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '128k',
      '-shortest',
      '-movflags', '+faststart',
      outputPath
    ];
  } else {
    // Without audio - use -t for duration and -an to exclude audio
    args = [
      '-y',
      '-i', mp4Path,
      '-vf', `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,${drawtextFilter}`,
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '23',
      '-threads', '2',
      '-pix_fmt', 'yuv420p',
      '-an', // No audio
      '-movflags', '+faststart',
      outputPath
    ];
  }

  console.log('[FFmpeg] Building video with args:', args.slice(0, 5).join(' '), '...');

  return new Promise((resolve, reject) => {
    const ffmpeg = spawn('ffmpeg', args);

    let stderr = '';
    ffmpeg.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    ffmpeg.on('close', (code) => {
      if (code === 0) {
        console.log('[FFmpeg] Video created successfully:', outputPath);
        resolve(outputPath);
      } else {
        console.error('[FFmpeg] Failed with code:', code);
        console.error('[FFmpeg] stderr:', stderr);
        reject(new Error(`FFmpeg failed with code ${code}`));
      }
    });

    ffmpeg.on('error', (err) => {
      reject(new Error(`Failed to spawn ffmpeg: ${err.message}`));
    });
  });
}

/**
 * Validate video using ffprobe
 */
function validateVideo(filePath) {
  const result = spawnSync('ffprobe', [
    '-v', 'error',
    '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height,codec_name,r_frame_rate,duration',
    '-of', 'csv=p=0',
    filePath
  ], { encoding: 'utf8' });

  if (result.status !== 0) {
    throw new Error('ffprobe failed');
  }

  const output = result.stdout.trim();
  const parts = output.split(',');

  const codec = parts[0];
  const width = parseInt(parts[1], 10);
  const height = parseInt(parts[2], 10);
  const fpsStr = parts[3];
  const duration = parseFloat(parts[4]);

  const fpsMatch = fpsStr.match(/(\d+)\/(\d+)|\d+/);
  const fps = fpsMatch ? parseInt(fpsMatch[0], 10) : 0;

  console.log(`[Validate] Video: ${codec}, ${width}x${height}, ${fps}fps, ${duration.toFixed(2)}s`);

  if (codec !== 'h264' && codec !== 'libx264') {
    throw new Error(`Invalid codec: ${codec}, expected h264`);
  }

  if (width !== 1080 || height !== 1920) {
    throw new Error(`Invalid resolution: ${width}x${height}, expected 1080x1920`);
  }

  if (fps !== 30) {
    throw new Error(`Invalid frame rate: ${fps}, expected 30`);
  }

  return true;
}

/**
 * Upload to R2 using the PowerShell script
 */
async function uploadToR2(channel, mp4Path, manifestPath, dryRun = false) {
  if (dryRun) {
    console.log('[DRY RUN] Would upload to R2:');
    console.log(`[DRY RUN]   MP4: ${mp4Path} -> ${channel}/`);
    console.log(`[DRY RUN]   Manifest: ${manifestPath} -> ${channel}/`);
    return;
  }

  const psScript = join(__dirname, 'push-r2-channel.ps1');
  const { spawnSync } = await import('node:child_process');

  const result = spawnSync('pwsh', [
    '-File', psScript,
    '-Channel', channel,
    '-Mp4Path', mp4Path,
    '-ManifestPath', manifestPath
  ], { encoding: 'utf8', env: process.env });

  if (result.status !== 0) {
    console.error('Upload failed:', result.stderr);
    throw new Error('R2 upload failed');
  }

  console.log(result.stdout);
}

/**
 * Generate the manifest JSON
 */
function generateManifest(story, channel, beatIndex, mp4FileName, tags = []) {
  return {
    id: `${channel}-${String(beatIndex).padStart(4, '0')}`,
    channel,
    title: story.title || story.hook,
    hook: story.hook,
    beats: story.beats || [],
    tags: tags.length ? tags : story.tags || [],
    r2_video_key: `${channel}/${mp4FileName}`,
    resolution: '1080x1920',
    frame_rate: 30,
    language: channel === 'natkhat-toons' ? 'hindi' : 'english'
  };
}

/**
 * Main function
 */
async function main() {
  const args = process.argv.slice(2);
  const options = parseArgs(args);

  if (options.help || !options.channel || !options.story) {
    if (!options.help) {
      console.error('Error: Missing required arguments');
    }
    showHelp();
    process.exit(options.help ? 0 : 1);
  }

  const channelConfig = CHANNELS[options.channel.replace(/-/g, '_')] || CHANNELS[options.channel];
  if (!channelConfig) {
    console.error(`Error: Unknown channel: ${options.channel}`);
    console.error('Valid channels:', Object.keys(CHANNELS).join(', '));
    process.exit(1);
  }

  const story = options.story;
  const dryRun = options.dryRun;

  console.log(`=== Building Roblox Short: ${options.channel} ===`);
  console.log('Dry run:', dryRun);
  console.log('Story hook:', story.hook);

  // Create output directories
  const queueDir = join('queue', options.channel);
  const manifestsDir = join('queue', 'manifests');
  mkdirSync(queueDir, { recursive: true });
  mkdirSync(manifestsDir, { recursive: true });

  // Generate unique filename
  const timestamp = Date.now();
  const mp4FileName = `${options.channel}-${timestamp}.mp4`;
  const manifestFileName = `${options.channel}-${timestamp}.json`;
  const mp4Path = join(queueDir, mp4FileName);
  const manifestPath = join(manifestsDir, manifestFileName);

  // Track used clips to avoid repetition
  const usedClips = new Set();

  // Generate video for each beat (we'll composite them into one)
  let beatVideos = [];
  let currentMood = 'neutral';

  const beats = story.beats || [];
  const hookText = story.hook || 'Untitled';

  // For simplicity, we'll use a single composite video with the hook text
  // In a more advanced version, we could composite multiple beats

  // Select clip based on mood from first beat, or fallback
  if (beats.length > 0 && beats[0].mood) {
    currentMood = beats[0].mood;
  }

  const clipPath = selectClip(currentMood, usedClips);
  console.log(`[Clip] Selected: ${clipPath}`);
  if (!existsSync(clipPath)) {
    throw new Error(`[Clip] No clip or fallback background found: ${clipPath}. Refusing to render a blank screen.`);
  }

  // Generate TTS audio for the hook (if available) or for each beat
  const tempDir = join(tmpdir(), `roblox-short-${timestamp}`);
  mkdirSync(tempDir, { recursive: true });

  // Same-day deduplication guard: check if there's already a schedule for this channel+date
  const today = new Date();
  const localDate = today.toISOString().split('T')[0]; // YYYY-MM-DD format
  let hasDuplicate = false;
  try {
    const hasSameDaySchedule = await loadHasSameDaySchedule();
    hasDuplicate = await hasSameDaySchedule(
      channelConfig.channel,
      localDate
    );
  } catch (dbError) {
    console.warn(`[Dedup] Database check unavailable, continuing: ${dbError.message}`);
  }
  if (hasDuplicate) {
    console.error(`[Dedup] Skipping: Already have a schedule for ${channelConfig.channel} on ${localDate}`);
    process.exit(1);
  }

  let audioPath = null;
  if (!dryRun) {
    // Try to generate TTS for the hook
    const audioPathTmp = join(tempDir, 'audio.ogg');
    audioPath = await generateTtsAudio(
      hookText,
      channelConfig.language,
      audioPathTmp,
      dryRun
    );
  }

  // Build the final video
  const outputPath = join(tempDir, 'output.mp4');
  const duration = Math.min(MAX_DURATION, Math.max(5, Math.ceil(hookText.length / 12)));
  const bgmPath = getBgmPath(options.bgm);
  const handle = channelConfig.channel === 'natkhat-toons' ? '@natkhattoons' : '@clipnest7876';
  await buildVideo(clipPath, audioPath, outputPath, hookText, dryRun, duration, bgmPath, handle);

  // Read and display video info before validation
  if (existsSync(outputPath)) {
    const stats = await import('node:fs/promises').then(fs => fs.stat(outputPath));
    console.log(`[File] Output size: ${stats.size.toLocaleString()} bytes`);

    // Validate the video
    validateVideo(outputPath);
  }

  // Copy to queue directory (or just reference it in dry-run)
  if (dryRun) {
    console.log(`[DRY RUN] Would copy to: ${mp4Path}`);
  } else {
    const { copyFileSync } = await import('node:fs');
    copyFileSync(outputPath, mp4Path);
    console.log(`[Output] MP4 written to: ${mp4Path}`);
  }

  // Generate and write manifest
  const manifest = generateManifest(story, channelConfig.channel, 0, mp4FileName, story.tags);
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(`[Output] Manifest written to: ${manifestPath}`);

  // Upload to R2
  await uploadToR2(channelConfig.channel, mp4Path, manifestPath, dryRun);

  // Cleanup temp files
  if (!dryRun) {
    try {
      const { rmSync } = await import('node:fs');
      rmSync(tempDir, { recursive: true, force: true });
      console.log('[Cleanup] Temp files removed');
    } catch (e) {
      // Non-critical
    }
  }

  console.log(`\n=== Complete ===`);
  console.log(`Output: ${mp4Path}`);
  console.log(`Manifest: ${manifestPath}`);
}

// Run main
main().catch(err => {
  console.error('Fatal error:', err.message);
  process.exit(1);
});