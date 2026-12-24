import { chromium } from 'playwright';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const WIDTH = 1080;
const HEIGHT = 1920;
const RENDER_FPS = 12;
const OUT_FPS = 30;
const VOICE = 'en-US-AndrewNeural'; // English-only

const CHANNEL = (process.env.CHANNEL || 'biohacker').toLowerCase(); // 'biohacker' | 'nexus'

const CHANNEL_PACKS = {
  nexus: [
    {
      genre: 'WHAT-IF HISTORY',
      scenes: [
        { act: '01 // HOOK', speak: 'What if the internet vanished for seventy-two hours?', strip: '72 HRS OFFLINE', sub: 'No cloud, no feeds', accent: '#D97706', pose: 'tea', align: 'center', fallbackBg: ['#1E293B', '#334155', '#0F172A'] },
        { act: '02 // SHIFT', speak: 'Paper maps return, cash replaces taps, and local radio becomes king.', strip: 'ANALOG REBOOT', sub: 'Back to physical layers', accent: '#C2410C', pose: 'point', align: 'left', fallbackBg: ['#451A03', '#78350F', '#1C1917'] },
        { act: '03 // PAYOFF', speak: 'By day three, neighborhoods talk again until the signal comes back.', strip: 'SIGNAL RETURNS', sub: 'Different world, same habit', accent: '#15803D', pose: 'crown', align: 'right', fallbackBg: ['#14532D', '#1E3A8A', '#090D16'] }
      ]
    }
  ],
  biohacker: [
    {
      genre: 'HUMAN VS NATURE',
      scenes: [
        { act: '01 // HOOK', speak: 'Humans are not the fastest sprinters on Earth—we are the best endurance hunters.', strip: 'BUILT TO OUTLAST', sub: 'Sweat > speed', accent: '#10B981', pose: 'point', align: 'center', fallbackBg: ['#064E3B', '#0F766E', '#090D16'] },
        { act: '02 // SHIFT', speak: 'Most mammals overheat after a few minutes of chasing, while our skin cools us in real time.', strip: 'LIQUID COOLING', sub: '2M+ sweat glands', accent: '#0EA5E9', pose: 'tea', align: 'left', fallbackBg: ['#0C4A6E', '#1E3A8A', '#090D16'] },
        { act: '03 // PAYOFF', speak: 'That evolutionary cheat code let humans run down prey twice their size.', strip: 'APEX STAMINA', sub: 'Biology wins the long game', accent: '#F59E0B', pose: 'crown', align: 'right', fallbackBg: ['#78350F', '#14532D', '#090D16'] }
      ]
    },
    {
      genre: 'CREATURE DECODE',
      scenes: [
        { act: '01 // HOOK', speak: 'Octopuses do not just have one brain—two-thirds of their neurons live in their arms.', strip: '9 BRAINS?', sub: 'Distributed intelligence', accent: '#8B5CF6', pose: 'point', align: 'left', fallbackBg: ['#312E81', '#1E1B4B', '#090D16'] },
        { act: '02 // SHIFT', speak: 'Each arm can taste, touch, and decide how to move without waiting for the head.', strip: 'LOCAL AUTOPILOT', sub: 'Zero-latency reflexes', accent: '#06B6D4', pose: 'tea', align: 'center', fallbackBg: ['#164E63', '#0F172A', '#020617'] },
        { act: '03 // PAYOFF', speak: 'Evolution solved parallel computing millions of years before we wrote code.', strip: 'BIO-PARALLELISM', sub: 'Nature did it first', accent: '#10B981', pose: 'crown', align: 'right', fallbackBg: ['#065F46', '#1E293B', '#090D16'] }
      ]
    },
    {
      genre: 'HUMAN HARDWARE',
      scenes: [
        { act: '01 // HOOK', speak: 'Your body runs on twenty watts of power—less than a dim hallway bulb.', strip: '20-WATT BRAIN', sub: 'Extreme efficiency', accent: '#F59E0B', pose: 'tea', align: 'center', fallbackBg: ['#451A03', '#1E293B', '#090D16'] },
        { act: '02 // SHIFT', speak: 'Yet it processes vision, balance, memory, and emotion simultaneously in real time.', strip: 'REAL-TIME OS', sub: '86B neurons online', accent: '#10B981', pose: 'point', align: 'right', fallbackBg: ['#064E3B', '#111827', '#030712'] },
        { act: '03 // PAYOFF', speak: 'Sleep is not downtime—it is the nightly maintenance sweep that keeps it sharp.', strip: 'NIGHTLY REBOOT', sub: 'Protect your hardware', accent: '#3B82F6', pose: 'crown', align: 'left', fallbackBg: ['#172554', '#0F172A', '#020617'] }
      ]
    }
  ]
};

const packs = CHANNEL_PACKS[CHANNEL] || CHANNEL_PACKS.biohacker;
const outDir = path.resolve('tmp');
const bgDir = path.join(outDir, 'backgrounds', CHANNEL);
const queueDir = path.resolve('queue', CHANNEL);
fs.mkdirSync(bgDir, { recursive: true });
fs.mkdirSync(queueDir, { recursive: true });

const ffmpegBin = process.env.FFMPEG_BIN || 'ffmpeg';
const ffprobeBin = ffmpegBin.replace(/ffmpeg(\.exe)?$/i, 'ffprobe$1');
const seed = Number(process.env.SEED ?? Math.floor(Math.random() * 100000));
const pack = packs[seed % packs.length];

async function getBackground(targetPath, fallbackHex) {
  if (fs.existsSync(targetPath) && fs.statSync(targetPath).size > 15000) return targetPath;
  const [c1, c2, c3] = fallbackHex;
  execFileSync(ffmpegBin, [
    '-y', '-f', 'lavfi', '-i', `color=c=${c1}:s=${WIDTH}x${HEIGHT}:d=1`,
    '-f', 'lavfi', '-i', `color=c=${c2}:s=${WIDTH}x${Math.round(HEIGHT * 0.55)}:d=1`,
    '-f', 'lavfi', '-i', `color=c=${c3}:s=${WIDTH}x${Math.round(HEIGHT * 0.35)}:d=1`,
    '-filter_complex', `[0:v][1:v]overlay=0:0[tmp];[tmp][2:v]overlay=0:${Math.round(HEIGHT * 0.65)},boxblur=36:4`,
    '-frames:v', '1', targetPath
  ], { stdio: 'pipe' });
  return targetPath;
}

const beats = [];
const voiceFiles = [];
let cursor = 0;

for (let i = 0; i < pack.scenes.length; i++) {
  const s = pack.scenes[i];
  const rawMp3 = path.join(outDir, `${CHANNEL}_raw_${seed}_${i}.mp3`);
  const cleanWav = path.join(outDir, `${CHANNEL}_beat_${seed}_${i}.wav`);
  execFileSync('edge-tts', ['--voice', VOICE, '--text', s.speak, '--write-media', rawMp3], { stdio: 'pipe' });
  execFileSync(ffmpegBin, [
    '-y', '-i', rawMp3,
    '-af', 'silenceremove=start_periods=1:start_silence=0.04:start_threshold=-45dB,acompressor=threshold=-18dB:ratio=3:attack=8:release=120,loudnorm=I=-15:TP=-1.5:LRA=9',
    '-ar', '44100', '-ac', '1', cleanWav
  ], { stdio: 'pipe' });
  const probe = JSON.parse(execFileSync(ffprobeBin, ['-v', 'quiet', '-print_format', 'json', '-show_format', cleanWav], { encoding: 'utf8' }));
  const dur = Number(probe.format.duration || 2.5);

  const bgPath = await getBackground(path.join(bgDir, `scene_${seed}_${i}.jpg`), s.fallbackBg);
  beats.push({
    ...s,
    t: cursor,
    bgUrl: 'data:image/jpeg;base64,' + fs.readFileSync(bgPath).toString('base64')
  });
  voiceFiles.push({ file: cleanWav, dur });
  cursor += dur + 0.08;
}

const listPath = path.join(outDir, `${CHANNEL}_voices_${seed}.txt`);
fs.writeFileSync(listPath, voiceFiles.map(v => `file '${v.file.replace(/\\/g, '/')}'`).join('\n'));
const voiceTrack = path.join(outDir, `${CHANNEL}_voiceover.wav`);
execFileSync(ffmpegBin, ['-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-ar', '44100', '-ac', '1', voiceTrack], { stdio: 'inherit' });

const totalProbe = JSON.parse(execFileSync(ffprobeBin, ['-v', 'quiet', '-print_format', 'json', '-show_format', voiceTrack], { encoding: 'utf8' }));
const durationSec = Math.max(5.0, Number(totalProbe.format.duration || 10) + 0.35);
const totalFrames = Math.ceil(durationSec * RENDER_FPS);

const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; background: #090D16; font-family: 'Segoe UI', system-ui, sans-serif; position: relative; }
  .bg-img { position: absolute; inset: -6%; width: 112%; height: 112%; object-fit: cover; filter: contrast(1.12) saturate(1.08) brightness(0.76); z-index: 1; }
  .vignette { position: absolute; inset: 0; z-index: 2; background: linear-gradient(180deg, rgba(9,13,22,0.45) 0%, rgba(9,13,22,0.08) 45%, rgba(9,13,22,0.72) 100%); }
  .top-tag { position: absolute; top: 84px; left: 56px; z-index: 20; background: #FFFDF8; color: #141820; padding: 14px 28px; border-radius: 10px; font-family: Consolas, monospace; font-size: 28px; font-weight: 800; letter-spacing: 0.1em; box-shadow: 0 14px 30px rgba(0,0,0,0.45); border-left: 12px solid #10B981; }
  .cutout { position: absolute; bottom: 260px; z-index: 12; width: 460px; height: 680px; filter: drop-shadow(0 22px 26px rgba(0,0,0,0.55)); }
  .strip-wrap { position: absolute; left: 48px; right: 48px; bottom: 96px; z-index: 25; }
  .paper-strip { background: #FFFDF8; color: #141820; padding: 28px 40px; clip-path: polygon(0% 10%, 4% 0%, 10% 11%, 94% 0%, 100% 14%, 97% 95%, 3% 98%, 0% 84%); box-shadow: 0 20px 40px rgba(0,0,0,0.55); }
  .strip-title { font-size: 76px; font-weight: 900; line-height: 1.0; letter-spacing: -0.02em; }
  .strip-sub { font-family: Consolas, monospace; font-size: 32px; color: #44403C; margin-top: 10px; font-weight: 700; }
</style>
</head>
<body>
  <img class="bg-img" id="bg" />
  <div class="vignette"></div>
  <div class="top-tag" id="act"></div>
  <svg class="cutout" id="char" viewBox="0 0 460 680">
    <line x1="190" y1="430" x2="155" y2="625" stroke="#FFFDF8" stroke-width="34" stroke-linecap="round"/>
    <line x1="190" y1="430" x2="155" y2="625" stroke="#141820" stroke-width="20" stroke-linecap="round"/>
    <line x1="270" y1="430" x2="305" y2="625" stroke="#FFFDF8" stroke-width="34" stroke-linecap="round"/>
    <line x1="270" y1="430" x2="305" y2="625" stroke="#141820" stroke-width="20" stroke-linecap="round"/>
    <rect x="145" y="275" width="170" height="190" rx="34" fill="#10B981" stroke="#FFFDF8" stroke-width="18"/>
    <rect x="145" y="275" width="170" height="190" rx="34" fill="#10B981" stroke="#141820" stroke-width="10"/>
    <path d="M150 320 Q70 340 85 250" fill="none" stroke="#141820" stroke-width="22" stroke-linecap="round"/>
    <path d="M310 320 Q395 300 385 215" fill="none" stroke="#141820" stroke-width="22" stroke-linecap="round"/>
    <g id="propTea"><rect x="52" y="210" width="66" height="54" rx="10" fill="#FFFDF8" stroke="#141820" stroke-width="8"/><path d="M118 222 Q138 237 118 252" fill="none" stroke="#141820" stroke-width="8"/></g>
    <g id="propCrown" style="display:none"><polygon points="155,95 190,30 230,82 270,30 305,95" fill="#FBBF24" stroke="#141820" stroke-width="10" stroke-linejoin="round"/></g>
    <circle cx="230" cy="175" r="96" fill="#FFFDF8" stroke="#141820" stroke-width="12"/>
    <path d="M140 140 Q230 55 320 140 Q275 112 230 124 Q185 112 140 140 Z" fill="#141820"/>
    <circle cx="195" cy="178" r="13" fill="#141820"/>
    <circle cx="265" cy="178" r="13" fill="#141820"/>
    <path d="M196 220 Q230 248 264 220" fill="none" stroke="#141820" stroke-width="11" stroke-linecap="round"/>
  </svg>
  <div class="strip-wrap">
    <div class="paper-strip" id="strip">
      <div class="strip-title" id="title"></div>
      <div class="strip-sub" id="sub"></div>
    </div>
  </div>
  <script>
    const beats = ${JSON.stringify(beats)};
    window.__renderFrame = function(t) {
      let idx = 0;
      for (let i = 0; i < beats.length; i++) if (t >= beats[i].t) idx = i;
      const b = beats[idx];
      const localT = Math.max(0, t - b.t);
      const act = document.getElementById('act');
      act.textContent = b.act + ' - ${pack.genre}';
      act.style.borderLeftColor = b.accent;
      document.getElementById('title').textContent = b.strip;
      document.getElementById('sub').textContent = b.sub;
      const bg = document.getElementById('bg');
      bg.src = b.bgUrl;
      bg.style.transform = 'translateX(' + (Math.sin(t * 0.55 + idx) * 28) + 'px) scale(' + (1.04 + Math.min(0.08, localT * 0.03)) + ')';
      const charEl = document.getElementById('char');
      charEl.style.left = b.align === 'left' ? '26%' : b.align === 'right' ? '74%' : '50%';
      const pop = Math.min(1, localT / 0.2);
      charEl.style.transform = 'translateX(-50%) translateY(' + ((1 - pop) * 44 + Math.sin(t * 3.8 + idx) * 16) + 'px) scale(' + (0.94 + pop * 0.06) + ')';
      document.getElementById('propTea').style.display = b.pose === 'tea' ? 'block' : 'none';
      document.getElementById('propCrown').style.display = b.pose === 'crown' ? 'block' : 'none';
      document.getElementById('strip').style.transform = 'translateY(' + ((1 - pop) * 32 + (((Math.floor(t * 12) % 3) - 1) * 3)) + 'px) rotate(' + ((idx % 2 === 0 ? -1.4 : 1.4) * pop).toFixed(2) + 'deg)';
    };
  </script>
</body>
</html>`;

const outPath = path.join(queueDir, `short-${CHANNEL}-${seed}.mp4`);
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'load' });

const ffmpeg = spawn(ffmpegBin, [
  '-y', '-f', 'image2pipe', '-vcodec', 'png', '-r', String(RENDER_FPS), '-i', '-',
  '-i', voiceTrack, '-r', String(OUT_FPS),
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'fast', '-crf', '19',
  '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart',
  outPath
], { stdio: ['pipe', 'ignore', 'inherit'] });

let stdinClosed = false;
ffmpeg.stdin.on('error', () => { stdinClosed = true; });
ffmpeg.stdin.on('close', () => { stdinClosed = true; });
const ffmpegDone = new Promise((res, rej) => {
  ffmpeg.on('error', rej);
  ffmpeg.on('close', (c) => c === 0 ? res() : rej(new Error('ffmpeg ' + c)));
});

for (let f = 0; f < totalFrames; f++) {
  if (stdinClosed || ffmpeg.exitCode !== null) break;
  await page.evaluate(async (time) => {
    window.__renderFrame(time);
    const img = document.getElementById('bg');
    if (img && img.src && !img.complete) await img.decode().catch(() => {});
  }, f / RENDER_FPS);
  const png = await page.screenshot({ type: 'png' });
  if (stdinClosed || ffmpeg.exitCode !== null) break;
  if (!ffmpeg.stdin.write(png)) await new Promise((r) => ffmpeg.stdin.once('drain', r));
}
if (!stdinClosed && !ffmpeg.stdin.writableEnded) ffmpeg.stdin.end();
await ffmpegDone;
await browser.close();
console.log('Queued:', outPath);