#!/usr/bin/env node
/**
 * Scene-based animated renderer (claude-animation-skills architecture).
 *
 * Pipeline per scene (keeps RAM low on 8 GB machines):
 *   spec -> HTML template (GSAP paused timeline) -> Playwright headless Chromium
 *   seeks timeline frame by frame -> JPEG/PNG frames -> FFmpeg scene clip
 *   (libx264 veryfast, -threads 2) -> concat demuxer -> AAC audio -> final mp4
 *   -> temp frames removed.
 *
 * Usage:
 *   node scripts/render-animated.mjs --channel nexusnode --format short --out tmp/test_nexusnode_short.mp4
 *   node scripts/render-animated.mjs --channel academic_biohacker --format long --duration 600
 *   node scripts/render-animated.mjs --channel natkhat_toons --format short
 *   node scripts/render-animated.mjs --channel clipnest7876 --format short --duration 15
 *
 * Options: --channel --format short|long --duration <sec> --out <mp4>
 *          --voice <audio> --bgm <audio> --bg <video> --encoder libx264|qsv
 *          --stills 2,10 --keep-frames --help
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATES = path.join(ROOT, 'templates', 'animated');
const SCENES_TMP = path.join(ROOT, 'tmp', 'scenes');
const GSAP_SRC = path.join(ROOT, 'node_modules', 'gsap', 'dist', 'gsap.min.js');
const POOL_DIR = process.env.ROBLOX_POOL_DIR || 'D:/roblox-pool';
const FFMPEG = process.env.FFMPEG_BIN || 'ffmpeg';
const FFPROBE = FFMPEG.replace(/ffmpeg(\.exe)?$/i, 'ffprobe$1');

const FORMATS = {
  short: { width: 1080, height: 1920, fps: 30, defaultDuration: 30, min: 12, max: 60 },
  long: { width: 1920, height: 1080, fps: 30, defaultDuration: 600, min: 10, max: 600 },
};

// ---------------------------------------------------------------------------
// Channels + stories
// ---------------------------------------------------------------------------

const CHANNELS = {
  nexusnode: {
    handle: '@nexusnode012',
    accent: '#38BDF8',
    template: 'nexusnode.html',
    transparent: false,
    scenes: [
      {
        kind: 'hook', kicker: 'NEXUS NODE // AI CODING',
        title: 'Stop Writing Boilerplate Code',
        lines: [
          'Stop writing boilerplate code by hand.',
          'This AI assistant builds whole features in seconds.',
          'Just describe the feature you need in plain words.',
        ],
      },
      {
        kind: 'code', kicker: 'PROMPT TO CODE',
        title: 'Describe It. It Builds It.',
        code: [
          '// prompt',
          'build feature: user login',
          'const auth = await agent.build({',
          '  tests: true,',
          '  review: true',
          '});',
          'OK 14 files written',
        ],
        lines: [
          'You describe the feature in plain words.',
          'The agent writes clean production code with tests.',
          'Review the diff and ship it.',
        ],
      },
      {
        kind: 'diagram', kicker: 'ARCHITECTURE',
        title: 'How The Agent Works',
        nodes: ['Prompt', 'Planner', 'Coder', 'Tests', 'Deploy'],
        lines: [
          'Your prompt flows through a planner.',
          'The planner splits the work into small tasks.',
          'The coder writes them and the test runner checks every change.',
          'Clean code goes straight to deploy.',
        ],
      },
      {
        kind: 'bars', kicker: 'RESULTS',
        title: '10x Faster Shipping',
        bars: [
          { label: 'Speed', value: 10, suffix: 'x', pct: 52 },
          { label: 'Review time', value: 50, suffix: '% less', pct: 76 },
          { label: 'Fewer bugs', value: 70, suffix: '% less', pct: 94 },
        ],
        lines: [
          'Teams ship features about ten times faster.',
          'Code review time drops by half.',
          'The agent handles the repetitive work for you.',
        ],
      },
      {
        kind: 'steps', kicker: 'PLAYBOOK',
        title: '3 Rules To Use It Well',
        steps: ['Keep each prompt small', 'Review every diff', 'Keep tests strict'],
        lines: [
          'Keep each prompt small and focused.',
          'Review every diff before you merge.',
          'Keep tests strict so the agent stays honest.',
        ],
      },
      {
        kind: 'outro', kicker: 'NEXUS NODE',
        title: 'Try It Free Today',
        lines: [
          'Try the tool free today.',
          'Follow Nexus Node for more practical AI coding tips.',
        ],
      },
      {
        kind: 'diagram', kicker: 'MOVING DATA',
        title: 'Data Pipeline',
        nodes: ['Events', 'Queue', 'Worker', 'Model', 'Insight'],
        lines: [
          'Data moves from events to insight.',
          'A queue buffers every event during traffic spikes.',
          'Workers clean and enrich each record automatically.',
          'The model turns clean data into clear insight.',
        ],
      },
      {
        kind: 'code', kicker: 'TESTS INCLUDED',
        title: 'Clean Code Every Time',
        code: [
          '// agent output',
          'agent.run("add search bar")',
          '  .plan()',
          '  .code()',
          '  .test()',
          'OK 24 tests passed',
        ],
        lines: [
          'Every feature arrives with unit tests.',
          'The agent runs the full test suite before you see the code.',
          'You get a short summary of what changed and why.',
        ],
      },
    ],
  },
  academic_biohacker: {
    handle: '@academicbiohacker',
    accent: '#34D399',
    template: 'academic_biohacker.html',
    transparent: false,
    scenes: [
      {
        kind: 'hook', kicker: 'NEUROSCIENCE',
        title: 'The 4 AM Routine That Rewires Your Brain',
        lines: [
          'Neuroscience shows why morning light resets your body clock.',
          'Ten bright minutes early in the day can change your focus for hours.',
        ],
      },
      {
        kind: 'diagram', kicker: 'CIRCADIAN RHYTHM',
        title: 'Morning Light Switch',
        nodes: ['Eyes', 'Brain Clock', 'Melatonin', 'Focus'],
        lines: [
          'Light hits the eyes in the morning.',
          'It signals the brain clock in the hypothalamus.',
          'The brain lowers melatonin and raises cortisol.',
          'That switch wakes up focus and alertness.',
        ],
      },
      {
        kind: 'timeline', kicker: 'TIMELINE',
        title: '30 Minutes After Waking',
        timeline: [
          { time: '0 min', label: 'Wake up' },
          { time: '5 min', label: 'Open curtains' },
          { time: '10 min', label: 'Step outside' },
          { time: '30 min', label: 'Clock reset' },
        ],
        lines: [
          'Open your curtains as soon as you wake.',
          'Step outside within thirty minutes of waking.',
          'Bright light in the first half hour is the key signal.',
        ],
      },
      {
        kind: 'callout', kicker: 'THE NUMBER',
        title: 'Ten Minutes Outside',
        stat: { value: 10, suffix: ' min', label: 'Bright morning light' },
        lines: [
          'Just ten minutes outside is enough.',
          'That small dose boosts dopamine and focus all day.',
        ],
      },
      {
        kind: 'steps', kicker: 'PROTOCOL',
        title: '3 Simple Steps',
        steps: ['Open the curtains', 'Step outside early', 'Keep the time fixed'],
        lines: [
          'Open the curtains every morning.',
          'Step outside early and face the sky.',
          'Keep the same time every day, even on weekends.',
        ],
      },
      {
        kind: 'outro', kicker: 'ACADEMIC BIOHACKER',
        title: 'Follow For More Science',
        lines: [
          'Follow Academic Biohacker for simple science you can use.',
          'New studies, explained in under a minute.',
        ],
      },
      {
        kind: 'callout', kicker: 'NIGHT MODE',
        title: 'Sleep Is A Repair Sweep',
        stat: { value: 86, suffix: 'B', label: 'Neurons maintained' },
        lines: [
          'Sleep is not downtime.',
          'It is the nightly repair sweep that keeps the brain sharp.',
          'Deep sleep clears waste and stores memory.',
        ],
      },
      {
        kind: 'timeline', kicker: 'WIND DOWN',
        title: 'One Calm Evening',
        timeline: [
          { time: '-4 h', label: 'Last coffee' },
          { time: '-2 h', label: 'Dim the lights' },
          { time: '-1 h', label: 'No screens' },
          { time: '0 h', label: 'Sleep' },
        ],
        lines: [
          'Cut coffee about four hours before bed.',
          'Dim the lights two hours before sleep.',
          'Put screens away one hour before bed.',
        ],
      },
    ],
  },
  natkhat_toons: {
    handle: '@natkhattoons',
    accent: '#F97316',
    template: 'natkhat_toons.html',
    transparent: false,
    scenes: [
      {
        kind: 'hook', kicker: 'FUNNY STORY',
        title: 'The Little Cat Who Thought He Was A Dog',
        lines: [
          'Meet Chip.',
          'A tiny cat who was sure he was a dog.',
        ],
      },
      {
        kind: 'story', kicker: 'CHAPTER 1',
        title: 'Chip Tries To Bark',
        bubble: 'Woof? Meow?',
        character: 'cat',
        lines: [
          'Chip watched the dog next door.',
          'He tried to bark back.',
          'What came out was a tiny squeak.',
        ],
      },
      {
        kind: 'play', play: 'chase', kicker: 'CHAPTER 2',
        title: 'The Backyard Chase',
        lines: [
          'He chased the ball across the yard.',
          'He wagged his tail and made everyone laugh.',
        ],
      },
      {
        kind: 'story', kicker: 'CHAPTER 3',
        title: 'Then He Saw The Mirror',
        bubble: 'Oh! I am a cat!',
        character: 'cat',
        lines: [
          'Then Chip saw himself in the mirror.',
          'He tilted his head and stared.',
          'The secret was out.',
        ],
      },
      {
        kind: 'play', play: 'friends', kicker: 'CHAPTER 4',
        title: 'A New Best Friend',
        lines: [
          'Chip still plays with the dog every single day.',
          'They share snacks and take naps in the sun.',
        ],
      },
      {
        kind: 'outro', kicker: 'NATKHAT TOONS',
        title: 'Follow For More Stories',
        lines: [
          'Follow Natkhat Toons for more funny stories.',
          'New stories for kids every week.',
        ],
      },
      {
        kind: 'story', kicker: 'BONUS',
        title: 'Chip Shares His Snack',
        bubble: 'One bite for you!',
        character: 'cat',
        lines: [
          'Chip found a big biscuit.',
          'He shared it with his best friend.',
          'Sharing made the snack taste even better.',
        ],
      },
      {
        kind: 'play', play: 'fort', kicker: 'BONUS',
        title: 'Rainy Day Fort',
        lines: [
          'On a rainy day they built a blanket fort.',
          'They told silly stories until the rain stopped.',
        ],
      },
    ],
  },
  clipnest7876: {
    handle: '@clipnest7876',
    accent: '#FB7185',
    template: 'clipnest7876.html',
    transparent: true,
    needsBackground: true,
    slugAliases: ['clipnest7876', 'clipnest'],
    scenes: [
      {
        kind: 'hook', kicker: 'LIFE HACK',
        title: 'Peel Garlic In Seconds',
        lines: [
          'Stop peeling garlic one clove at a time.',
          'Here is a much faster way.',
        ],
      },
      {
        kind: 'captions', kicker: 'STEP 1',
        title: 'Shake The Jar For Ten Seconds',
        lines: [
          'Put the whole head in a jar.',
          'Shake it hard for ten seconds.',
          'The skins fall right off.',
        ],
      },
      {
        kind: 'outro', kicker: 'DONE',
        title: 'Every Clove Falls Out Peeled',
        lines: [
          'Every clove falls out perfectly peeled.',
          'Follow for more quick hacks.',
        ],
      },
      {
        kind: 'captions', kicker: 'STEP 1',
        title: 'This Phone Setting Saves Battery',
        lines: [
          'Turn on this hidden battery setting.',
          'It limits background app activity.',
          'Your phone lasts much longer all day.',
        ],
      },
    ],
  },
};

const CHANNEL_ALIASES = {
  nexusnode: 'nexusnode', nexus_node: 'nexusnode', nexus: 'nexusnode',
  academic_biohacker: 'academic_biohacker', academicbiohacker: 'academic_biohacker',
  biohacker: 'academic_biohacker', academic: 'academic_biohacker',
  natkhat_toons: 'natkhat_toons', natkhattoons: 'natkhat_toons',
  natkhaat_toons: 'natkhat_toons', natkhaattoons: 'natkhat_toons',
  natkhat: 'natkhat_toons', toons: 'natkhat_toons',
  clipnest7876: 'clipnest7876', clipnest: 'clipnest7876',
};

function normalizeChannel(input) {
  const key = String(input || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  return CHANNEL_ALIASES[key] || null;
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const out = {
    channel: null, format: 'short', duration: null, out: null, voice: null, bgm: null,
    bg: null, encoder: 'libx264', stills: [], keepFrames: false, help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => argv[++i];
    if (arg === '--channel' || arg === '-c') out.channel = next();
    else if (arg === '--format' || arg === '-f') out.format = String(next() || '').toLowerCase();
    else if (arg === '--duration' || arg === '-d') out.duration = Number(next());
    else if (arg === '--out' || arg === '--output' || arg === '-o') out.out = next();
    else if (arg === '--voice') out.voice = next();
    else if (arg === '--bgm') out.bgm = next();
    else if (arg === '--bg') out.bg = next();
    else if (arg === '--encoder') out.encoder = String(next() || 'libx264').toLowerCase();
    else if (arg === '--stills') out.stills = String(next() || '').split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
    else if (arg === '--keep-frames') out.keepFrames = true;
    else if (arg === '--help' || arg === '-h') out.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return out;
}

function usage() {
  console.log('Usage: node scripts/render-animated.mjs --channel <name> --format short|long [options]');
  console.log('Channels:', Object.keys(CHANNELS).join(', '));
  console.log('Formats:  short = 1080x1920 (default 30s, 12-60s), long = 1920x1080 (default 600s, 10-600s)');
  console.log('Options:  --duration <sec> --out <mp4> --voice <audio> --bgm <audio> --bg <video>');
  console.log('          --encoder libx264|qsv --stills 2,10 --keep-frames');
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function log(msg) { console.log(msg); }

function runFfmpeg(args, label) {
  const r = spawnSync(FFMPEG, args, { encoding: 'utf8' });
  if (r.status !== 0) {
    throw new Error(`${label || 'ffmpeg'} failed (exit ${r.status}):\n${(r.stderr || '').slice(-2500)}`);
  }
  return r;
}

function wordList(text) {
  return String(text || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
}

function chunkWords(words, duration) {
  const chunks = [];
  let i = 0;
  while (i < words.length) {
    const remaining = words.length - i;
    let take;
    if (remaining <= 4) take = remaining;
    else {
      take = 3;
      if (words.slice(i, i + 4).join(' ').length <= 24) take = 4;
    }
    chunks.push(words.slice(i, i + take));
    i += take;
  }
  const totalWords = chunks.reduce((sum, c) => sum + c.length, 0) || 1;
  let cursor = 0;
  return chunks.map((wordsChunk, idx) => {
    const start = (cursor / totalWords) * duration;
    cursor += wordsChunk.length;
    const end = idx === chunks.length - 1 ? duration : (cursor / totalWords) * duration;
    return { text: wordsChunk.join(' '), start: Number(start.toFixed(3)), end: Number(end.toFixed(3)) };
  });
}

function buildSceneSpecs(channelKey, format, targetDuration) {
  const cfg = CHANNELS[channelKey];
  const fmt = FORMATS[format];
  const make = (scene, duration) => {
    const narration = scene.lines.join(' ');
    const maxWords = Math.max(5, Math.round(duration * 2.6));
    const useWords = wordList(narration).slice(0, maxWords);
    return {
      channel: channelKey,
      handle: cfg.handle,
      accent: cfg.accent,
      format,
      width: fmt.width,
      height: fmt.height,
      fps: fmt.fps,
      duration,
      captions: chunkWords(useWords, duration),
      scene,
    };
  };

  if (format === 'short') {
    const picks = cfg.scenes.slice(0, 6);
    const each = Number((targetDuration / picks.length).toFixed(3));
    return picks.map((s, idx) => make(s, idx === picks.length - 1
      ? Number((targetDuration - each * (picks.length - 1)).toFixed(3)) : each));
  }

  // Long form: cycle chapters, size each by narration length, trim the last one.
  const result = [];
  let t = 0;
  let idx = 0;
  while (t < targetDuration - 0.001 && result.length < 400) {
    const scene = cfg.scenes[idx % cfg.scenes.length];
    const narration = scene.lines.join(' ');
    const natural = Math.min(60, Math.max(15, Math.round(wordList(narration).length / 2.5)));
    const remaining = Number((targetDuration - t).toFixed(3));
    const dur = Math.min(natural, remaining);
    if (dur < 2) break;
    result.push(make(scene, Number(dur.toFixed(3))));
    t += dur;
    idx++;
  }
  return result;
}

// Background resolver for clipnest: channel asset ALWAYS beats pool roblox_bg.
function resolveBackground(channelKey, overridePath) {
  const cfg = CHANNELS[channelKey];
  const slugs = cfg.slugAliases || [channelKey];
  const exts = ['mp4', 'webm', 'mov', 'mkv', 'png', 'jpg', 'jpeg', 'webp'];
  const checked = [];
  const add = (p) => { if (p && !checked.includes(p)) checked.push(p); };
  const firstExisting = (list) => {
    for (const p of list) {
      if (!p) continue;
      add(p);
      if (fs.existsSync(p)) {
        try { if (fs.statSync(p).isFile() && fs.statSync(p).size > 1024) return p; } catch { /* keep looking */ }
      }
    }
    return null;
  };

  if (overridePath) {
    add(overridePath);
    if (!fs.existsSync(overridePath)) {
      throw new Error(`Background override not found: ${overridePath}`);
    }
    return path.resolve(overridePath);
  }

  const envKey = `BACKGROUND_${channelKey.toUpperCase()}`;
  // 1) explicit per-channel env override
  if (process.env[envKey]) {
    const p = process.env[envKey];
    add(p);
    if (fs.existsSync(p) && fs.statSync(p).size > 1024) return path.resolve(p);
    throw new Error(`${envKey} points to a missing or empty file: ${p}`);
  }

  // 2) channel-specific assets in the project (always first)
  const channelProject = [];
  for (const slug of slugs) {
    for (const ext of exts) channelProject.push(path.join(ROOT, 'assets', 'backgrounds', `${slug}.${ext}`));
    for (const ext of exts) channelProject.push(path.join(ROOT, 'public', 'backgrounds', `${slug}.${ext}`));
  }
  let found = firstExisting(channelProject);
  if (found) return found;

  // 3) channel-specific assets inside the pool
  const channelPool = [];
  for (const slug of slugs) {
    for (const ext of exts) channelPool.push(path.join(POOL_DIR, 'assets', 'backgrounds', `${slug}.${ext}`));
    for (const ext of exts) channelPool.push(path.join(POOL_DIR, 'assets', `${slug}.${ext}`));
  }
  found = firstExisting(channelPool);
  if (found) return found;

  // 4) generic project default, then generic env, then pool roblox_bg fallback
  const generic = [];
  for (const ext of exts) generic.push(path.join(ROOT, 'assets', 'backgrounds', `default.${ext}`));
  if (process.env.BACKGROUND_PATH) generic.push(process.env.BACKGROUND_PATH);
  for (const ext of ['mp4', 'webm', 'mov', 'png', 'jpg', 'jpeg']) generic.push(path.join(POOL_DIR, 'assets', `roblox_bg.${ext}`));
  found = firstExisting(generic);
  if (found) return found;

  throw new Error(
    `No background video/image found for ${channelKey}. Refusing to render a blank screen. ` +
    `Put one at assets/backgrounds/${slugs[0]}.mp4, or pass --bg <file>, or set ${envKey}. Checked:\n  ` +
    checked.join('\n  ')
  );
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function writeSceneJob(jobDir, spec) {
  const templatePath = path.join(TEMPLATES, CHANNELS[spec.channel].template);
  if (!fs.existsSync(templatePath)) throw new Error(`Missing template: ${templatePath}`);
  const html = fs.readFileSync(templatePath, 'utf8');
  const data = JSON.stringify(spec).replace(/</g, '\\u003c');
  const filled = html
    .replace('__DURATION__', Number(spec.duration).toFixed(3))
    .replace('__SPEC__', data);
  fs.writeFileSync(path.join(jobDir, 'index.html'), filled);
}

async function captureSceneFrames(page, spec, outDir, transparent) {
  fs.mkdirSync(outDir, { recursive: true });
  const fps = spec.fps;
  const totalFrames = Math.max(1, Math.round(spec.duration * fps));
  const ext = transparent ? 'png' : 'jpg';
  for (let f = 0; f < totalFrames; f++) {
    const t = f / fps;
    await page.evaluate((time) => window.__seek(time), t);
    const framePath = path.join(outDir, `frame_${String(f).padStart(5, '0')}.${ext}`);
    if (transparent) {
      await page.screenshot({ path: framePath, type: 'png', omitBackground: true });
    } else {
      await page.screenshot({ path: framePath, type: 'jpeg', quality: 94 });
    }
  }
  return { framesDir: outDir, ext, totalFrames };
}

function encoderArgs(encoder, fps) {
  const base = ['-threads', '2', '-r', String(fps), '-pix_fmt', 'yuv420p'];
  if (encoder === 'qsv') {
    return ['-c:v', 'h264_qsv', '-preset', 'veryfast', '-global_quality', '23', ...base];
  }
  return ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', ...base];
}

function encodeSceneClip({ framesDir, ext, fps, duration, outPath, encoder, backgroundPath, width, height }) {
  const pattern = path.join(framesDir, `frame_%05d.${ext}`).replace(/\\/g, '/');
  let args;
  if (backgroundPath) {
    const bg = path.resolve(backgroundPath).replace(/\\/g, '/');
    const filter = `[0:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1,fps=${fps},eq=gamma=1.4:brightness=0.06:saturation=1.3:contrast=1.03[bg];[bg][1:v]overlay=0:0:format=auto,format=yuv420p[v]`;
    args = [
      '-y', '-stream_loop', '-1', '-i', bg,
      '-framerate', String(fps), '-i', pattern,
      '-filter_complex', filter,
      '-map', '[v]', '-t', String(duration), '-an',
      ...encoderArgs(encoder, fps), outPath,
    ];
  } else {
    args = [
      '-y', '-framerate', String(fps), '-i', pattern,
      '-t', String(duration), '-an',
      ...encoderArgs(encoder, fps), outPath,
    ];
  }
  runFfmpeg(args, `scene encode (${path.basename(outPath)})`);
}

function muxFinal({ jobDir, sceneFiles, outputPath, totalDuration, voice, bgm, fps }) {
  const listPath = path.join(jobDir, 'concat.txt');
  const lines = sceneFiles.map((f) => `file '${path.resolve(f).replace(/\\/g, '/').replace(/'/g, "'\\''")}'`);
  fs.writeFileSync(listPath, lines.join('\n') + '\n');

  const inputs = ['-f', 'concat', '-safe', '0', '-i', listPath];
  let filter;
  if (voice && bgm) {
    inputs.push('-i', voice, '-stream_loop', '-1', '-i', bgm);
    filter = '[1:a]aresample=44100,volume=1.0[v];[2:a]aresample=44100,volume=0.16[m];[v]apad=whole_dur=' +
      totalDuration + '[vp];[vp][m]amix=inputs=2:duration=first:dropout_transition=0[aout]';
  } else if (voice) {
    inputs.push('-i', voice);
    filter = `[1:a]aresample=44100,apad=whole_dur=${totalDuration}[aout]`;
  } else if (bgm) {
    inputs.push('-stream_loop', '-1', '-i', bgm);
    filter = `[1:a]aresample=44100,volume=0.22,atrim=0:${totalDuration}[aout]`;
  } else {
    inputs.push('-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo');
    filter = '[1:a]anull[aout]';
  }

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const args = [
    '-y', ...inputs,
    '-filter_complex', filter,
    '-map', '0:v:0', '-map', '[aout]',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-ar', '44100',
    '-t', String(totalDuration), '-movflags', '+faststart',
    outputPath,
  ];
  runFfmpeg(args, 'final mux');
}

function probeVideo(filePath) {
  const r = spawnSync(FFPROBE, [
    '-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=codec_name,width,height:format=duration',
    '-of', 'json', filePath,
  ], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffprobe failed for ${filePath}: ${r.stderr}`);
  const json = JSON.parse(r.stdout || '{}');
  const stream = (json.streams && json.streams[0]) || {};
  return {
    codec: stream.codec_name,
    width: Number(stream.width),
    height: Number(stream.height),
    duration: Number((json.format && json.format.duration) || 0),
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) { usage(); return; }

  if (!opts.channel) {
    throw new Error(`Missing --channel. Valid channels: ${Object.keys(CHANNELS).join(', ')}`);
  }
  const channelKey = normalizeChannel(opts.channel);
  if (!channelKey) {
    throw new Error(`Unknown channel: ${opts.channel}. Valid channels: ${Object.keys(CHANNELS).join(', ')}`);
  }
  const format = opts.format;
  if (!FORMATS[format]) throw new Error(`Unknown format: ${opts.format}. Valid formats: short, long`);
  if (opts.encoder !== 'libx264' && opts.encoder !== 'qsv') {
    throw new Error(`Unknown encoder: ${opts.encoder}. Use libx264 or qsv.`);
  }
  for (const [name, p] of [['--voice', opts.voice], ['--bgm', opts.bgm], ['--bg', opts.bg]]) {
    if (p && !fs.existsSync(p)) throw new Error(`${name} file not found: ${p}. Refusing to render without it.`);
  }
  if (!fs.existsSync(GSAP_SRC)) {
    throw new Error(`GSAP not found at ${GSAP_SRC}. Run: npm install gsap`);
  }

  const fmt = FORMATS[format];
  const targetDuration = opts.duration == null
    ? fmt.defaultDuration
    : Math.max(fmt.min, Math.min(fmt.max, Number(opts.duration)));
  if (!Number.isFinite(targetDuration)) throw new Error('--duration must be a number');
  if (opts.duration != null && (opts.duration < fmt.min || opts.duration > fmt.max)) {
    log(`Note: duration clamped to ${fmt.min}-${fmt.max}s for ${format} format -> ${targetDuration}s`);
  }

  const channelCfg = CHANNELS[channelKey];
  const backgroundPath = channelCfg.needsBackground ? resolveBackground(channelKey, opts.bg) : null;
  const specs = buildSceneSpecs(channelKey, format, targetDuration);
  if (specs.length === 0) throw new Error('No scenes were built for this request.');

  const outPath = path.resolve(opts.out || path.join('tmp', `${channelKey}_${format}.mp4`));
  const jobId = `${channelKey}_${format}_${Date.now()}`;
  const jobDir = path.join(SCENES_TMP, jobId);
  fs.mkdirSync(path.join(jobDir, 'vendor'), { recursive: true });
  fs.copyFileSync(GSAP_SRC, path.join(jobDir, 'vendor', 'gsap.min.js'));
  fs.copyFileSync(path.join(TEMPLATES, 'shared.js'), path.join(jobDir, 'shared.js'));

  log(`=== render-animated ===`);
  log(`Channel:  ${channelKey}  (${channelCfg.handle})`);
  log(`Format:   ${format}  ${fmt.width}x${fmt.height} @ ${fmt.fps}fps, target ${targetDuration}s`);
  if (backgroundPath) log(`Background: ${backgroundPath}`);
  log(`Scenes:   ${specs.length} (chunked render -> ${path.relative(ROOT, jobDir)})`);
  if (!opts.bgm) {
    const defaultBgm = path.join(POOL_DIR, 'assets', 'bgm_hero.mp3');
    if (fs.existsSync(defaultBgm)) opts.bgm = defaultBgm;
  }
  log(`Audio:    ${opts.voice ? 'voice + ' : ''}${opts.bgm ? path.basename(opts.bgm) : 'silent track'}`);

  const browser = await chromium.launch({ headless: true, args: ['--force-color-profile=srgb'] });
  const page = await browser.newPage({
    viewport: { width: fmt.width, height: fmt.height },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  page.on('pageerror', (err) => { pageErrors.push(err.message); });

  const sceneFiles = [];
  const startedAt = Date.now();
  try {
    for (let i = 0; i < specs.length; i++) {
      const spec = specs[i];
      const sceneStart = Date.now();
      writeSceneJob(jobDir, spec);
      await page.goto(pathToFileURL(path.join(jobDir, 'index.html')).href, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      try {
        await page.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 20000 });
      } catch {
        throw new Error(`Template error in scene ${i + 1} (${spec.scene.kind}): ${pageErrors.join(' | ') || 'timeline did not become ready'}`);
      }
      if (pageErrors.length) throw new Error(`Template error in scene ${i + 1}: ${pageErrors.join(' | ')}`);

      const framesDir = path.join(jobDir, `frames_${i}`);
      const clipPath = path.join(jobDir, `clip_${i}.mp4`);
      log(`[${i + 1}/${specs.length}] scene "${spec.scene.title}" (${spec.scene.kind}, ${spec.duration}s, ${spec.captions.length} captions)`);
      const captured = await captureSceneFrames(page, spec, framesDir, Boolean(channelCfg.transparent));
      encodeSceneClip({
        ...captured,
        fps: fmt.fps,
        duration: spec.duration,
        outPath: clipPath,
        encoder: opts.encoder,
        backgroundPath,
        width: fmt.width,
        height: fmt.height,
      });
      sceneFiles.push(clipPath);
      if (!opts.keepFrames) fs.rmSync(framesDir, { recursive: true, force: true });
      log(`      scene done in ${((Date.now() - sceneStart) / 1000).toFixed(1)}s`);
    }

    log('Concatenating scenes with FFmpeg concat demuxer...');
    const actualTotal = Number(specs.reduce((sum, s) => sum + s.duration, 0).toFixed(3));
    muxFinal({
      jobDir, sceneFiles, outputPath: outPath, totalDuration: actualTotal,
      voice: opts.voice, bgm: opts.bgm, fps: fmt.fps,
    });

    const info = probeVideo(outPath);
    if (info.width !== fmt.width || info.height !== fmt.height) {
      throw new Error(`Output resolution mismatch: ${info.width}x${info.height}, expected ${fmt.width}x${fmt.height}`);
    }
    if (info.codec !== 'h264' && info.codec !== 'hevc') {
      throw new Error(`Output codec mismatch: ${info.codec}, expected h264`);
    }
    if (Math.abs(info.duration - actualTotal) > 1.5) {
      throw new Error(`Output duration mismatch: ${info.duration}s, expected ${actualTotal}s`);
    }

    for (const t of opts.stills) {
      const base = outPath.replace(/\.mp4$/i, '');
      const stillPath = `${base}_${t}s.png`;
      runFfmpeg(['-y', '-ss', String(t), '-i', outPath, '-frames:v', '1', stillPath], 'still extract');
      log(`Still t=${t}s: ${path.relative(ROOT, stillPath)}`);
    }

    log(`OK ${path.relative(ROOT, outPath)} -> ${info.codec} ${info.width}x${info.height}, ${info.duration.toFixed(2)}s, ` +
      `${(fs.statSync(outPath).size / 1024 / 1024).toFixed(2)} MB in ${((Date.now() - startedAt) / 1000).toFixed(1)}s`);
  } finally {
    await browser.close();
    if (!opts.keepFrames) fs.rmSync(jobDir, { recursive: true, force: true });
    else log(`Kept temp files: ${jobDir}`);
  }
}

main().catch((err) => {
  console.error(`render-animated failed: ${err.message}`);
  process.exitCode = 1;
});
