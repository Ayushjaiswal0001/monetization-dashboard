import { chromium } from 'playwright';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const WIDTH = 1080;
const HEIGHT = 1920;
const FPS = 30;

const beats = [
  { say: 'Stop shipping silent text boxes on dark gradients.', kicker: '01 / HOOK', stat: '0% RETENTION', note: 'Flat FFmpeg drawtext fails on Shorts' },
  { say: 'Build editorial scenes with real pacing, charts, and voice.', kicker: '02 / SYSTEM', stat: '1080x1920', note: 'Frame-locked DOM + SVG + TTS' },
  { say: 'Mux clean narration and export straight to your queue.', kicker: '03 / SHIP', stat: 'H.264 READY', note: 'Verified before cron dispatch' }
];

const outDir = path.resolve('tmp');
fs.mkdirSync(outDir, { recursive: true });

const ffmpegBin = process.env.FFMPEG_BIN || 'ffmpeg';
const ffprobeBin = ffmpegBin.replace(/ffmpeg(\.exe)?$/i, 'ffprobe$1');

const voiceFiles = [];
for (let i = 0; i < beats.length; i++) {
  const mp3 = path.join(outDir, `beat_${i}.mp3`);
  execFileSync('edge-tts', ['--voice', 'en-US-GuyNeural', '--rate', '+6%', '--text', beats[i].say, '--write-media', mp3], { stdio: 'inherit' });
  const probe = JSON.parse(execFileSync(ffprobeBin, ['-v', 'quiet', '-print_format', 'json', '-show_format', mp3], { encoding: 'utf8' }));
  voiceFiles.push({ mp3, dur: Number(probe.format.duration || 2.5) });
}

const listPath = path.join(outDir, 'voices.txt');
fs.writeFileSync(listPath, voiceFiles.map(v => `file '${v.mp3.replace(/\\/g, '/')}'`).join('\n'));
const voiceTrack = path.join(outDir, 'voiceover.wav');
execFileSync(ffmpegBin, ['-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-ar', '44100', '-ac', '1', voiceTrack], { stdio: 'inherit' });

const totalProbe = JSON.parse(execFileSync(ffprobeBin, ['-v', 'quiet', '-print_format', 'json', '-show_format', voiceTrack], { encoding: 'utf8' }));
const durationSec = Math.max(4, Number(totalProbe.format.duration || 8) + 0.35);
const totalFrames = Math.ceil(durationSec * FPS);

const windows = [];
let cursor = 0;
for (const v of voiceFiles) {
  windows.push({ start: cursor, end: cursor + v.dur });
  cursor += v.dur;
}

const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden;
    background: #F4EFE6;
    color: #18181B;
    font-family: Georgia, 'Times New Roman', serif;
    position: relative;
  }
  .grain {
    position: absolute; inset: 0; pointer-events: none; opacity: 0.045;
    background-image: radial-gradient(#18181B 1px, transparent 1px);
    background-size: 6px 6px;
  }
  .frame {
    position: relative; height: 100%; padding: 116px 76px 104px;
    display: flex; flex-direction: column; justify-content: space-between;
  }
  .top { display: flex; justify-content: space-between; align-items: center; border-bottom: 1.5px solid #D6CFC2; padding-bottom: 24px; }
  .mono { font-family: Consolas, monospace; font-size: 24px; letter-spacing: 0.14em; color: #52525B; }
  .chip { background: #E06D53; color: #FFFDF9; padding: 8px 18px; border-radius: 999px; font-family: Consolas, monospace; font-size: 22px; font-weight: 700; }
  .hero-stat { font-size: 112px; line-height: 0.96; letter-spacing: -0.04em; font-weight: 400; margin-top: 32px; }
  .note { font-family: Consolas, monospace; font-size: 28px; color: #52525B; margin-top: 18px; }
  .bars { display: flex; align-items: flex-end; gap: 22px; height: 280px; margin-top: 40px; padding: 28px; background: #FFFDF9; border: 1.5px solid #E2DBD0; border-radius: 28px; }
  .bar { flex: 1; background: #18181B; border-radius: 14px 14px 4px 4px; height: 20%; }
  .bar.hot { background: #E06D53; }
  .bottom { display: grid; grid-template-columns: 1fr 230px; gap: 28px; align-items: end; }
  .quote { background: #FFFDF9; border: 1.5px solid #E2DBD0; border-radius: 28px; padding: 34px 38px; font-size: 38px; line-height: 1.28; min-height: 210px; }
  .pip { width: 230px; height: 230px; border-radius: 999px; background: #18181B; border: 4px solid #FFFDF9; box-shadow: 0 18px 40px rgba(24,24,27,0.16); display: grid; place-items: center; overflow: hidden; }
  svg#avatar { width: 180px; height: 180px; }
</style>
</head>
<body>
  <div class="grain"></div>
  <div class="frame">
    <div>
      <div class="top">
        <span class="mono" id="kicker">01 / HOOK</span>
        <span class="chip">WARM CANVAS</span>
      </div>
      <div class="hero-stat" id="stat">0% RETENTION</div>
      <div class="note" id="note">Flat FFmpeg drawtext fails on Shorts</div>
      <div class="bars">
        <div class="bar" id="b0"></div>
        <div class="bar" id="b1"></div>
        <div class="bar hot" id="b2"></div>
        <div class="bar" id="b3"></div>
        <div class="bar" id="b4"></div>
      </div>
    </div>
    <div class="bottom">
      <div class="quote" id="quote"></div>
      <div class="pip">
        <svg id="avatar" viewBox="0 0 160 160">
          <circle cx="80" cy="64" r="34" fill="#E8C39E" />
          <path d="M36 152 Q44 108 80 108 Q116 108 124 152 Z" fill="#FFFDF9" />
          <circle cx="68" cy="60" r="4" fill="#18181B" />
          <circle cx="92" cy="60" r="4" fill="#18181B" />
          <rect id="mouth" x="69" y="76" width="22" height="5" rx="2.5" fill="#18181B" />
        </svg>
      </div>
    </div>
  </div>
  <script>
    const beats = ${JSON.stringify(beats)};
    const windows = ${JSON.stringify(windows)};
    const targets = [35, 58, 94, 72, 86];
    window.__renderFrame = function(t) {
      let idx = 0;
      for (let i = 0; i < beats.length; i++) if (t >= beats[i].t) idx = i;
      const b = beats[idx];
      document.getElementById('kicker').textContent = b.kicker;
      document.getElementById('stat').textContent = b.stat;
      document.getElementById('note').textContent = b.note;
      document.getElementById('quote').textContent = b.say;

      const speaking = windows.some(w => t >= w.start && t <= w.end);
      const h = speaking ? (5 + Math.abs(Math.sin(t * 16)) * 16) : 4;
      const mouth = document.getElementById('mouth');
      mouth.setAttribute('height', String(h));
      mouth.setAttribute('y', String(78 - h / 2));

      const k = Math.min(1, ((t % 3.2) / 1.1));
      for (let i = 0; i < 5; i++) {
        const val = Math.max(16, targets[i] * (0.45 + 0.55 * k) + Math.sin(t * 4 + i) * 6);
        document.getElementById('b' + i).style.height = val.toFixed(1) + '%';
      }
    };
  </script>
</body>
</html>`;

const outPath = path.join(outDir, 'warm-canvas-demo.mp4');
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'load' });

const ffmpeg = spawn(ffmpegBin, [
  '-y',
  '-f', 'image2pipe', '-vcodec', 'png', '-r', String(FPS), '-i', '-',
  '-i', voiceTrack,
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'fast', '-crf', '20',
  '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart',
  outPath
], { stdio: ['pipe', 'ignore', 'inherit'] });

for (let f = 0; f < totalFrames; f++) {
  await page.evaluate((time) => window.__renderFrame(time), f / FPS);
  ffmpeg.stdin.write(await page.screenshot({ type: 'png' }));
}
ffmpeg.stdin.end();
await new Promise((res, rej) => ffmpeg.on('close', c => c === 0 ? res() : rej(new Error('ffmpeg ' + c))));
await browser.close();
console.log('Rendered:', outPath);