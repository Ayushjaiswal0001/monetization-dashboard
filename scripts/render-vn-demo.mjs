import { chromium } from 'playwright';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const WIDTH = 1080;
const HEIGHT = 1920;
const FPS = 30;

const DEFAULT_VOICE = process.env.TTS_VOICE || 'hi-IN-SwaraNeural';

const beats = [
  {
    name: 'ARIA',
    mood: 'smirk',
    pose: -8,
    voice: DEFAULT_VOICE,
    speak: 'ज़्यादातर Shorts तीन सेकंड में scroll हो जाते हैं, क्योंकि स्क्रीन में कोई reaction ही नहीं होता।',
    caption: '3 sec mein scroll — ZERO reaction!',
    pop: { badge: 'DROP-OFF', big: '3.0s', sub: 'Static frames = dead watchtime', accent: '#FF4D4D' }
  },
  {
    name: 'ARIA',
    mood: 'shock',
    pose: 11,
    voice: DEFAULT_VOICE,
    speak: 'जैसे ही character pose बदले और pop cards hit करें, लोग रुककर देखने लगते हैं।',
    caption: 'Pose + POP cards = HOOK!',
    pop: { badge: 'RETENTION', big: '2.4x', sub: 'Beat-synced visual punches', accent: '#00C2FF' }
  },
  {
    name: 'ARIA',
    mood: 'laugh',
    pose: -4,
    voice: DEFAULT_VOICE,
    speak: 'साफ़ voice pacing और bold captions के साथ queue एकदम studio level लगता है।',
    caption: 'Clean voice + BOLD subs = SHIP!',
    pop: { badge: 'VERDICT', big: 'LIVE', sub: 'Ready for Shorts & Reels', accent: '#16A34A' }
  }
];

const outDir = path.resolve('tmp');
fs.mkdirSync(outDir, { recursive: true });

const ffmpegBin = process.env.FFMPEG_BIN || 'ffmpeg';
const ffprobeBin = ffmpegBin.replace(/ffmpeg(\.exe)?$/i, 'ffprobe$1');

const voiceFiles = [];
let cursor = 0;
for (let i = 0; i < beats.length; i++) {
  const mp3 = path.join(outDir, `vn_hi_beat_${i}.mp3`);
  execFileSync('edge-tts', ['--voice', beats[i].voice, '--text', beats[i].speak, '--write-media', mp3], { stdio: 'inherit' });
  const probe = JSON.parse(execFileSync(ffprobeBin, ['-v', 'quiet', '-print_format', 'json', '-show_format', mp3], { encoding: 'utf8' }));
  const dur = Number(probe.format.duration || 3.0);
  beats[i].t = cursor;
  voiceFiles.push({ mp3, dur, start: cursor, end: cursor + dur });
  cursor += dur + 0.16;
}

const listPath = path.join(outDir, 'vn_hi_voices.txt');
fs.writeFileSync(listPath, voiceFiles.map(v => `file '${v.mp3.replace(/\\/g, '/')}'`).join('\n'));
const voiceTrack = path.join(outDir, 'vn_hi_voiceover.wav');
execFileSync(ffmpegBin, ['-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-ar', '44100', '-ac', '1', voiceTrack], { stdio: 'inherit' });

const totalProbe = JSON.parse(execFileSync(ffprobeBin, ['-v', 'quiet', '-print_format', 'json', '-show_format', voiceTrack], { encoding: 'utf8' }));
const durationSec = Math.max(5, Number(totalProbe.format.duration || 9) + 0.45);
const totalFrames = Math.ceil(durationSec * FPS);
const windows = voiceFiles.map(v => ({ start: v.start, end: v.end }));

const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden;
    background: #FFF4E0;
    font-family: 'Segoe UI', system-ui, sans-serif;
    position: relative;
  }
  .bg {
    position: absolute; inset: -60px;
    background:
      radial-gradient(circle at 18% 18%, #FFBE3B 0%, transparent 42%),
      radial-gradient(circle at 86% 24%, #FF5E62 0%, transparent 44%),
      radial-gradient(circle at 52% 76%, #FF9966 0%, transparent 52%),
      linear-gradient(160deg, #FFE6B8 0%, #FFD09B 55%, #FFB48A 100%);
  }
  .sunburst {
    position: absolute; left: 50%; top: 46%;
    width: 1900px; height: 1900px; margin-left: -950px; margin-top: -950px;
    background: repeating-conic-gradient(from 0deg, rgba(255,255,255,0.22) 0deg 10deg, transparent 10deg 20deg);
    border-radius: 50%; opacity: 0.55;
  }
  .stage {
    position: relative; width: 100%; height: 100%;
    display: flex; flex-direction: column; justify-content: flex-end;
    padding: 0 44px 56px;
  }
  .popup {
    position: absolute; top: 96px; right: 44px; z-index: 6;
    min-width: 430px;
    background: #FFFDF9; color: #111111;
    border-radius: 32px;
    padding: 28px 34px;
    border: 5px solid #111111;
    box-shadow: 10px 12px 0px #111111;
    transform-origin: top right;
  }
  .pop-badge {
    display: inline-block;
    background: #111111; color: #FFE600;
    font-size: 22px; font-weight: 900; letter-spacing: 0.14em;
    padding: 7px 16px; border-radius: 999px;
  }
  .pop-big { font-size: 86px; font-weight: 900; line-height: 0.98; margin-top: 10px; }
  .pop-sub { font-size: 28px; color: #27272A; margin-top: 8px; font-weight: 700; }
  .char-wrap {
    position: absolute; left: 40%; bottom: 455px;
    transform: translateX(-50%);
    width: 820px; height: 1120px;
  }
  svg#char { width: 100%; height: 100%; overflow: visible; filter: drop-shadow(0 18px 0 rgba(17,17,17,0.16)); }
  .box {
    position: relative; z-index: 5;
    background: #FFE600;
    border: 6px solid #111111;
    border-radius: 34px;
    padding: 28px 38px 36px;
    box-shadow: 12px 14px 0px #111111;
  }
  .tag {
    display: inline-block;
    background: #111111; color: #FFE600;
    font-weight: 900; font-size: 26px; letter-spacing: 0.12em;
    padding: 8px 20px; border-radius: 999px; margin-bottom: 14px;
  }
  .line {
    color: #111111;
    font-size: 88px;
    line-height: 1.06;
    font-weight: 900;
    letter-spacing: -0.02em;
    min-height: 196px;
    text-shadow: 0 3px 0 rgba(255,255,255,0.65);
  }
</style>
</head>
<body>
  <div class="bg" id="bg"></div>
  <div class="sunburst" id="rays"></div>
  <div class="stage">
    <div class="popup" id="popup">
      <div class="pop-badge" id="popBadge">DROP-OFF</div>
      <div class="pop-big" id="popBig">3.0s</div>
      <div class="pop-sub" id="popSub">Static frames = dead watchtime</div>
    </div>

    <div class="char-wrap">
      <svg id="char" viewBox="0 0 800 1100">
        <g id="bodyGroup" transform="translate(400, 620)">
          <path d="M-240 480 Q-215 220 0 210 Q215 220 240 480 Z" fill="#111827" stroke="#FF5E62" stroke-width="10" />
          <path d="M-85 220 L0 395 L85 220 Z" fill="#FFFDF9" />
          <rect x="-46" y="130" width="92" height="110" rx="34" fill="#F5C5A3" />
          <g id="headGroup" transform="translate(0, 0)">
            <path d="M-195 -40 Q-220 210 -150 320 L150 320 Q220 210 195 -40 Z" fill="#181224" />
            <path d="M-155 -60 Q-155 155 0 185 Q155 155 155 -60 Q145 -210 0 -210 Q-145 -210 -155 -60 Z" fill="#FAD3B8" stroke="#111111" stroke-width="6" />
            <ellipse id="blushL" cx="-88" cy="36" rx="30" ry="14" fill="#FF4D6D" opacity="0.35" />
            <ellipse id="blushR" cx="88" cy="36" rx="30" ry="14" fill="#FF4D6D" opacity="0.35" />
            <g id="eyeL">
              <ellipse cx="-68" cy="-8" rx="35" ry="40" fill="#FFFFFF" stroke="#111111" stroke-width="4" />
              <circle cx="-64" cy="-6" r="22" fill="#2563EB" />
              <circle cx="-55" cy="-16" r="9" fill="#FFFFFF" />
            </g>
            <g id="eyeR">
              <ellipse cx="68" cy="-8" rx="35" ry="40" fill="#FFFFFF" stroke="#111111" stroke-width="4" />
              <circle cx="64" cy="-6" r="22" fill="#2563EB" />
              <circle cx="73" cy="-16" r="9" fill="#FFFFFF" />
            </g>
            <path id="mouth" d="M-32 82 Q0 105 32 82" fill="#E11D48" stroke="#111111" stroke-width="6" stroke-linecap="round" />
            <path d="M-165 -70 Q-120 -235 0 -235 Q125 -235 165 -70 Q110 -150 58 -72 Q15 -165 -35 -68 Q-95 -158 -165 -70 Z" fill="#181224" />
          </g>
        </g>
      </svg>
    </div>

    <div class="box" id="subBox">
      <div class="tag" id="tag">ARIA</div>
      <div class="line" id="line"></div>
    </div>
  </div>
  <script>
    const beats = ${JSON.stringify(beats)};
    const windows = ${JSON.stringify(windows)};
    function popEase(x) {
      x = Math.min(1, Math.max(0, x));
      const c1 = 1.70158, c3 = c1 + 1;
      return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
    }
    window.__renderFrame = function(t) {
      let idx = 0;
      for (let i = 0; i < beats.length; i++) if (t >= beats[i].t) idx = i;
      const b = beats[idx];
      document.getElementById('tag').textContent = b.name + ' · ' + b.mood.toUpperCase();

      const localT = Math.max(0, t - b.t);
      const words = b.caption.split(' ');
      const shownCount = Math.max(1, Math.min(words.length, Math.ceil((localT / 1.45) * words.length)));
      document.getElementById('line').textContent = words.slice(0, shownCount).join(' ');

      const subSpring = localT < 0.32 ? popEase(localT / 0.32) : 1 + Math.sin(t * 7) * 0.015;
      document.getElementById('subBox').style.transform = 'scale(' + subSpring.toFixed(3) + ')';

      const pop = document.getElementById('popup');
      pop.style.borderColor = b.pop.accent;
      document.getElementById('popBadge').textContent = b.pop.badge;
      document.getElementById('popBig').textContent = b.pop.big;
      document.getElementById('popBig').style.color = b.pop.accent;
      document.getElementById('popSub').textContent = b.pop.sub;
      const s = localT < 0.42 ? popEase(localT / 0.42) : 1 + Math.sin(localT * 3.8) * 0.03;
      pop.style.opacity = String(Math.min(1, localT / 0.12));
      pop.style.transform = 'scale(' + s.toFixed(3) + ') rotate(' + ((1 - Math.min(1, localT / 0.35)) * 6) + 'deg)';

      document.getElementById('rays').style.transform = 'rotate(' + (t * 14) + 'deg)';

      const speaking = windows.some(w => t >= w.start && t <= w.end);
      const breath = Math.sin(t * 2.8) * 12;
      const tilt = b.pose + (speaking ? Math.sin(t * 7) * 4 : Math.sin(t * 2) * 1.5);
      const blink = (Math.floor(t * 0.5) % 6 === 0) && ((t * 0.5) % 1 < 0.09);

      document.getElementById('bodyGroup').setAttribute('transform', 'translate(400, ' + (620 + breath) + ')');
      document.getElementById('headGroup').setAttribute('transform', 'translate(0, ' + (speaking ? Math.sin(t * 12) * 9 : 0) + ') rotate(' + tilt + ')');

      const eyeScale = blink ? 0.08 : (b.mood === 'shock' ? 1.22 : 1);
      document.getElementById('eyeL').setAttribute('transform', 'translate(-68,-8) scale(1,' + eyeScale + ') translate(68,8)');
      document.getElementById('eyeR').setAttribute('transform', 'translate(68,-8) scale(1,' + eyeScale + ') translate(-68,8)');

      const blush = b.mood === 'laugh' ? '0.65' : '0.32';
      document.getElementById('blushL').setAttribute('opacity', blush);
      document.getElementById('blushR').setAttribute('opacity', blush);

      const open = speaking ? (12 + Math.abs(Math.sin(t * 17)) * 28) : (b.mood === 'laugh' ? 18 : 4);
      const mouthD = b.mood === 'shock'
        ? 'M-22 76 Q0 ' + (76 + open * 1.3) + ' 22 76 Q0 ' + (76 - open * 0.3) + ' -22 76 Z'
        : 'M-36 78 Q0 ' + (78 + open) + ' 36 78 Q0 ' + (88 + open * 0.35) + ' -36 78 Z';
      document.getElementById('mouth').setAttribute('d', mouthD);
    };
  </script>
</body>
</html>`;

const outPath = path.join(outDir, 'vn-hinglish-pop.mp4');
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