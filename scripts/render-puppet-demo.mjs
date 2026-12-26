import { chromium } from 'playwright';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const WIDTH = 1080;
const HEIGHT = 1920;
const FPS = 30;

const beats = [
  { say: 'Once a quiet studio traded flat text for a lantern stage.', chapter: 'ACT I', cue: 'raise' },
  { say: 'Jointed figures moved on thin rods behind warm linen.', chapter: 'ACT II', cue: 'wave' },
  { say: 'Now every Short carries motion, breath, and voice.', chapter: 'ACT III', cue: 'bow' }
];

const outDir = path.resolve('tmp');
fs.mkdirSync(outDir, { recursive: true });

const ffmpegBin = process.env.FFMPEG_BIN || 'ffmpeg';
const ffprobeBin = ffmpegBin.replace(/ffmpeg(\.exe)?$/i, 'ffprobe$1');

const voiceFiles = [];
for (let i = 0; i < beats.length; i++) {
  const mp3 = path.join(outDir, `puppet_beat_${i}.mp3`);
  execFileSync('edge-tts', ['--voice', 'en-US-AndrewNeural', '--rate=-2%', '--text', beats[i].say, '--write-media', mp3], { stdio: 'inherit' });
  const probe = JSON.parse(execFileSync(ffprobeBin, ['-v', 'quiet', '-print_format', 'json', '-show_format', mp3], { encoding: 'utf8' }));
  voiceFiles.push({ mp3, dur: Number(probe.format.duration || 2.8) });
}

const listPath = path.join(outDir, 'puppet_voices.txt');
fs.writeFileSync(listPath, voiceFiles.map(v => `file '${v.mp3.replace(/\\/g, '/')}'`).join('\n'));
const voiceTrack = path.join(outDir, 'puppet_voiceover.wav');
execFileSync(ffmpegBin, ['-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-ar', '44100', '-ac', '1', voiceTrack], { stdio: 'inherit' });

const totalProbe = JSON.parse(execFileSync(ffprobeBin, ['-v', 'quiet', '-print_format', 'json', '-show_format', voiceTrack], { encoding: 'utf8' }));
const durationSec = Math.max(5, Number(totalProbe.format.duration || 9) + 0.4);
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
    background: #1A120B;
    font-family: Georgia, 'Times New Roman', serif;
    position: relative;
  }
  .wood-frame {
    position: absolute; inset: 44px;
    border: 26px solid #3B2516;
    border-radius: 28px;
    box-shadow: inset 0 0 0 6px #23140B, 0 24px 60px rgba(0,0,0,0.65);
    overflow: hidden;
  }
  #screen {
    position: relative; width: 100%; height: 100%;
    background: radial-gradient(circle at 50% 42%, #FFF3D1 0%, #F2C98A 48%, #B8793B 100%);
  }
  .grain {
    position: absolute; inset: 0; pointer-events: none; opacity: 0.08;
    background-image: radial-gradient(#3B2516 1px, transparent 1px);
    background-size: 7px 7px;
  }
  .header {
    position: absolute; top: 56px; left: 56px; right: 56px;
    display: flex; justify-content: space-between; align-items: center;
    color: #2B1A10; z-index: 5;
  }
  .act { font-family: Consolas, monospace; font-size: 26px; letter-spacing: 0.2em; font-weight: 700; }
  .title { font-size: 32px; font-style: italic; }
  svg#stage { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 3; }
  .caption-box {
    position: absolute; left: 56px; right: 56px; bottom: 56px; z-index: 6;
    background: rgba(26, 18, 11, 0.88);
    color: #FFF4DC;
    border: 2px solid #7C5230;
    border-radius: 20px;
    padding: 30px 38px;
    font-size: 40px; line-height: 1.32; text-align: center;
  }
</style>
</head>
<body>
  <div class="wood-frame">
    <div id="screen">
      <div class="grain"></div>
      <div class="header">
        <span class="act" id="act">ACT I</span>
        <span class="title">Shadow Puppets</span>
      </div>
      <svg id="stage" viewBox="0 0 940 1740">
        <!-- Back scenery silhouettes -->
        <path d="M0 1120 Q180 930 340 1120 T720 1120 L940 1120 L940 1740 L0 1740 Z" fill="#3A2416" opacity="0.55" />
        <polygon points="140,1120 220,760 300,1120" fill="#2A190F" opacity="0.7" />
        <polygon points="690,1120 785,710 880,1120" fill="#2A190F" opacity="0.7" />

        <!-- Puppet 1 (left storyteller) + rods -->
        <g id="puppetA" transform="translate(310, 1080)">
          <line x1="0" y1="0" x2="-40" y2="680" stroke="#160E09" stroke-width="6" opacity="0.75" />
          <path d="M-55 240 L55 240 L38 450 L-38 450 Z" fill="#180F0A" />
          <g id="armA" transform="translate(45, 275)">
            <line x1="0" y1="0" x2="120" y2="-45" stroke="#180F0A" stroke-width="18" stroke-linecap="round" />
            <line x1="120" y1="-45" x2="210" y2="660" stroke="#160E09" stroke-width="4" opacity="0.65" />
          </g>
          <g id="headA" transform="translate(0, 165)">
            <circle cx="0" cy="0" r="68" fill="#180F0A" />
            <polygon points="0,-95 28,-52 -28,-52" fill="#180F0A" />
            <circle cx="24" cy="-8" r="10" fill="#FFF3D1" />
            <path id="jawA" d="M12 28 Q34 36 52 26" stroke="#FFF3D1" stroke-width="6" fill="none" stroke-linecap="round" />
          </g>
        </g>

        <!-- Puppet 2 (right listener) + rods -->
        <g id="puppetB" transform="translate(640, 1120)">
          <line x1="0" y1="0" x2="35" y2="640" stroke="#160E09" stroke-width="6" opacity="0.75" />
          <path d="M-48 230 L48 230 L34 420 L-34 420 Z" fill="#180F0A" />
          <g id="headB" transform="translate(0, 162)">
            <circle cx="0" cy="0" r="62" fill="#180F0A" />
            <circle cx="-22" cy="-6" r="9" fill="#FFF3D1" />
          </g>
        </g>
      </svg>
      <div class="caption-box" id="caption"></div>
    </div>
  </div>
  <script>
    const beats = ${JSON.stringify(beats)};
    const windows = ${JSON.stringify(windows)};
    window.__renderFrame = function(t) {
      let idx = 0;
      for (let i = 0; i < beats.length; i++) if (t >= beats[i].t) idx = i;
      const b = beats[idx];
      document.getElementById('act').textContent = b.chapter;
      document.getElementById('caption').textContent = b.say;

      const flicker = 0.94 + Math.sin(t * 11) * 0.04 + Math.cos(t * 23) * 0.02;
      document.getElementById('screen').style.filter = 'brightness(' + flicker.toFixed(3) + ')';

      const speaking = windows.some(w => t >= w.start && t <= w.end);
      const bobA = Math.sin(t * 3.1) * 14;
      const nodA = speaking ? Math.sin(t * 14) * 7 : Math.sin(t * 2) * 2;
      const jawOpen = speaking ? 26 + Math.abs(Math.sin(t * 15)) * 18 : 26;
      const armAngle = b.cue === 'raise' ? -24 + Math.sin(t * 4) * 12 : b.cue === 'wave' ? -45 + Math.sin(t * 7) * 18 : 10;

      document.getElementById('puppetA').setAttribute('transform', 'translate(' + (300 + Math.sin(t * 1.4) * 22) + ', ' + (1080 + bobA) + ')');
      document.getElementById('headA').setAttribute('transform', 'translate(0, 165) rotate(' + nodA + ')');
      document.getElementById('jawA').setAttribute('d', 'M12 28 Q34 ' + jawOpen + ' 52 26');
      document.getElementById('armA').setAttribute('transform', 'translate(45, 275) rotate(' + armAngle + ')');

      const bobB = Math.cos(t * 2.4) * 10;
      document.getElementById('puppetB').setAttribute('transform', 'translate(' + (645 - Math.sin(t * 1.2) * 14) + ', ' + (1120 + bobB) + ')');
      document.getElementById('headB').setAttribute('transform', 'translate(0, 162) rotate(' + (Math.sin(t * 2.2) * 4) + ')');
    };
  </script>
</body>
</html>`;

const outPath = path.join(outDir, 'shadow-puppet-demo.mp4');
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
