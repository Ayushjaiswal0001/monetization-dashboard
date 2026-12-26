import { chromium } from 'playwright';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const WIDTH = 1080;
const HEIGHT = 1920;
const RENDER_FPS = 12;
const OUT_FPS = 30;
const PRIMARY_VOICE = process.env.TTS_VOICE || 'hi-IN-SwaraNeural';
const FALLBACK_VOICE = 'hi-IN-MadhurNeural';

const beats = [
  {
    act: '01 // HOOK',
    rate: '+16%',
    pitch: '+8Hz',
    volume: '+10%',
    gapAfter: 0.10,
    speak: '\u0930\u0941\u0915\u094B! \u0924\u0940\u0928 \u0938\u0947\u0915\u0902\u0921 \u092E\u0947\u0902 \u0935\u0940\u0921\u093F\u092F\u094B \u0915\u094D\u092F\u094B\u0902 \u092E\u0930 \u091C\u093E\u0924\u093E \u0939\u0948\u0964',
    strip: 'RUKO! 3 SEC DEAD?',
    sub: 'Boring voice = instant swipe',
    accent: '#D97706'
  },
  {
    act: '02 // LAYERED DEPTH',
    rate: '+8%',
    pitch: '+3Hz',
    volume: '+6%',
    gapAfter: 0.14,
    speak: '\u0915\u091F\u0947 \u0915\u093E\u0917\u095B, \u0905\u0938\u0932\u0940 \u0936\u0948\u0921\u094B... \u0914\u0930 \u090F\u0915 \u0927\u092E\u093E\u0915\u0947\u0926\u093E\u0930 \u0939\u0941\u0915\u0964',
    strip: 'DEPTH + PUNCH',
    sub: 'Cutouts + real drop shadows',
    accent: '#C2410C'
  },
  {
    act: '03 // SHIP IT',
    rate: '+14%',
    pitch: '+6Hz',
    volume: '+12%',
    gapAfter: 0.08,
    speak: '\u0905\u092C \u0932\u0917\u093E \u0928 \u0926\u092E! \u0938\u0940\u0927\u093E \u0915\u094D\u092F\u0942 \u092E\u0947\u0902 \u0921\u093E\u0932\u094B\u0964',
    strip: 'NOW THAT HITS!',
    sub: 'Queue-ready Shorts & Reels',
    accent: '#15803D'
  }
];

const outDir = path.resolve('tmp');
fs.mkdirSync(outDir, { recursive: true });

const ffmpegBin = process.env.FFMPEG_BIN || 'ffmpeg';
const ffprobeBin = ffmpegBin.replace(/ffmpeg(\.exe)?$/i, 'ffprobe$1');

function synthEdgeTts(beat, outMp3) {
  const attempts = [
    [PRIMARY_VOICE, ['--rate', beat.rate, '--pitch', beat.pitch, '--volume', beat.volume]],
    [PRIMARY_VOICE, ['--rate', beat.rate]],
    [PRIMARY_VOICE, []],
    [FALLBACK_VOICE, ['--rate', beat.rate]],
    [FALLBACK_VOICE, []]
  ];

  for (const [voice, extraArgs] of attempts) {
    try {
      const args = ['--voice', voice, ...extraArgs, '--text', beat.speak, '--write-media', outMp3];
      execFileSync('edge-tts', args, { stdio: 'pipe' });
      if (fs.existsSync(outMp3) && fs.statSync(outMp3).size > 0) return voice;
    } catch {
      // try next prosody/voice fallback
    }
  }
  throw new Error(`edge-tts failed for beat: ${beat.act}`);
}

const voiceFiles = [];
let cursor = 0;
for (let i = 0; i < beats.length; i++) {
  const rawMp3 = path.join(outDir, `paper_raw_${i}.mp3`);
  const punchMp3 = path.join(outDir, `paper_beat_${i}.wav`);
  const usedVoice = synthEdgeTts(beats[i], rawMp3);

  // Trim dead tails and add subtle presence compression so delivery feels less sleepy
  execFileSync(ffmpegBin, [
    '-y', '-i', rawMp3,
    '-af', 'silenceremove=start_periods=1:start_silence=0.05:start_threshold=-45dB,acompressor=threshold=-18dB:ratio=3:attack=8:release=120,loudnorm=I=-15:TP=-1.5:LRA=9',
    '-ar', '44100', '-ac', '1',
    punchMp3
  ], { stdio: 'pipe' });

  const probe = JSON.parse(execFileSync(ffprobeBin, ['-v', 'quiet', '-print_format', 'json', '-show_format', punchMp3], { encoding: 'utf8' }));
  const dur = Number(probe.format.duration || 2.5);
  beats[i].t = cursor;
  beats[i].voice = usedVoice;
  voiceFiles.push({ file: punchMp3, dur, start: cursor, end: cursor + dur });
  cursor += dur + (beats[i].gapAfter ?? 0.12);
}

const listPath = path.join(outDir, 'paper_voices.txt');
fs.writeFileSync(listPath, voiceFiles.map(v => `file '${v.file.replace(/\\/g, '/')}'`).join('\n'));
const voiceTrack = path.join(outDir, 'paper_voiceover.wav');
execFileSync(ffmpegBin, ['-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-ar', '44100', '-ac', '1', voiceTrack], { stdio: 'inherit' });

const totalProbe = JSON.parse(execFileSync(ffprobeBin, ['-v', 'quiet', '-print_format', 'json', '-show_format', voiceTrack], { encoding: 'utf8' }));
const durationSec = Math.max(4.5, Number(totalProbe.format.duration || 8) + 0.35);
const totalFrames = Math.ceil(durationSec * RENDER_FPS);

const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden;
    background: #F5EFE4;
    font-family: 'Segoe UI', system-ui, sans-serif;
    position: relative;
  }
  .fiber {
    position: absolute; inset: 0; pointer-events: none; opacity: 0.14;
    background-image:
      radial-gradient(circle at 15% 20%, rgba(120, 83, 49, 0.35) 1px, transparent 1.5px),
      radial-gradient(circle at 80% 65%, rgba(68, 46, 28, 0.28) 1px, transparent 1.5px);
    background-size: 18px 18px, 27px 27px;
  }
  .top-tag {
    position: absolute; top: 92px; left: 64px; z-index: 20;
    background: #FFFDF8; color: #1F1A17;
    padding: 14px 28px; border-radius: 8px;
    font-family: Consolas, monospace; font-size: 28px; font-weight: 700; letter-spacing: 0.12em;
    box-shadow: 0 10px 24px rgba(31, 26, 23, 0.18);
    border-left: 10px solid #D97706;
  }
  .sun {
    position: absolute; top: 220px; right: 120px; z-index: 2;
    width: 250px; height: 250px; border-radius: 50%;
    background: #FBBF24;
    box-shadow: 0 18px 36px rgba(120, 65, 10, 0.24), inset 0 -10px 20px rgba(217, 119, 6, 0.35);
  }
  .cloud {
    position: absolute; z-index: 4;
    background: #FFFDF8; border-radius: 999px;
    box-shadow: 0 14px 28px rgba(31, 26, 23, 0.16);
  }
  .cloud::before, .cloud::after {
    content: ''; position: absolute; background: #FFFDF8; border-radius: 50%;
  }
  .cloud.c1 { width: 250px; height: 86px; top: 340px; left: 90px; }
  .cloud.c1::before { width: 118px; height: 118px; top: -54px; left: 32px; }
  .cloud.c1::after { width: 92px; height: 92px; top: -36px; left: 122px; }
  .layer {
    position: absolute; left: -8%; right: -8%; bottom: 0;
    border-top-left-radius: 46% 24%; border-top-right-radius: 54% 28%;
  }
  .hill-back { height: 960px; background: #D6C3A5; z-index: 5; box-shadow: 0 -16px 36px rgba(31, 26, 23, 0.14); }
  .hill-mid  { height: 740px; background: #B89972; z-index: 7; box-shadow: 0 -20px 44px rgba(31, 26, 23, 0.22); }
  .hill-front{ height: 520px; background: #8C6A4A; z-index: 9; box-shadow: 0 -24px 52px rgba(31, 26, 23, 0.28); }
  .bee {
    position: absolute; top: 690px; left: 540px; z-index: 12;
    width: 190px; height: 124px; border-radius: 999px;
    background: repeating-linear-gradient(90deg, #F59E0B 0 38px, #1F1A17 38px 72px);
    box-shadow: 0 22px 34px rgba(31, 26, 23, 0.28);
  }
  .bee::after {
    content: ''; position: absolute; top: -46px; left: 58px;
    width: 78px; height: 56px; border-radius: 50%;
    background: rgba(255, 253, 248, 0.92);
    box-shadow: 0 8px 16px rgba(31, 26, 23, 0.14);
  }
  .strip-wrap {
    position: absolute; left: 52px; right: 52px; bottom: 130px; z-index: 25;
    display: flex; flex-direction: column; gap: 18px;
  }
  .paper-strip {
    background: #FFFDF8; color: #1F1A17;
    padding: 30px 42px;
    clip-path: polygon(0% 8%, 3% 0%, 7% 11%, 12% 2%, 94% 0%, 100% 10%, 98% 92%, 92% 100%, 5% 96%, 0% 88%);
    box-shadow: 0 18px 34px rgba(20, 14, 9, 0.34);
  }
  .strip-title { font-size: 74px; font-weight: 900; line-height: 1.02; letter-spacing: -0.02em; }
  .strip-sub { font-family: Consolas, monospace; font-size: 32px; color: #57534E; margin-top: 10px; font-weight: 700; }
</style>
</head>
<body>
  <div class="fiber"></div>
  <div class="top-tag" id="act">01 // HOOK</div>
  <div class="sun" id="sun"></div>
  <div class="cloud c1" id="cloud"></div>
  <div class="layer hill-back" id="h1"></div>
  <div class="layer hill-mid" id="h2"></div>
  <div class="layer hill-front" id="h3"></div>
  <div class="bee" id="bee"></div>
  <div class="strip-wrap">
    <div class="paper-strip" id="strip">
      <div class="strip-title" id="title">RUKO! 3 SEC DEAD?</div>
      <div class="strip-sub" id="sub">Boring voice = instant swipe</div>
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
      act.textContent = b.act;
      act.style.borderLeftColor = b.accent;

      document.getElementById('title').textContent = b.strip;
      document.getElementById('sub').textContent = b.sub;

      const jitterY = ((Math.floor(t * 12) % 3) - 1) * 4;
      const strip = document.getElementById('strip');
      const pop = Math.min(1, localT / 0.24);
      strip.style.transform = 'translateY(' + ((1 - pop) * 40 + jitterY) + 'px) rotate(' + ((idx % 2 === 0 ? -1.4 : 1.4) * pop).toFixed(2) + 'deg)';

      document.getElementById('sun').style.transform = 'translateY(' + (Math.sin(t * 1.1) * 14) + 'px)';
      document.getElementById('cloud').style.transform = 'translateX(' + ((t * 18) % 140) + 'px)';
      document.getElementById('bee').style.transform = 'translate(' + (Math.sin(t * 1.7) * 85) + 'px, ' + (Math.cos(t * 3.1) * 26) + 'px) rotate(' + (Math.sin(t * 2.5) * 9) + 'deg)';
      document.getElementById('h1').style.transform = 'translateX(' + (Math.sin(t * 0.5) * 12) + 'px)';
      document.getElementById('h2').style.transform = 'translateX(' + (Math.cos(t * 0.65) * 20) + 'px)';
      document.getElementById('h3').style.transform = 'translateX(' + (Math.sin(t * 0.8) * 28) + 'px)';
    };
  </script>
</body>
</html>`;

const outPath = path.join(outDir, 'papercraft-demo.mp4');
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'load' });

const ffmpeg = spawn(ffmpegBin, [
  '-y',
  '-f', 'image2pipe', '-vcodec', 'png', '-r', String(RENDER_FPS), '-i', '-',
  '-i', voiceTrack,
  '-r', String(OUT_FPS),
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'fast', '-crf', '20',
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
  await page.evaluate((time) => window.__renderFrame(time), f / RENDER_FPS);
  const png = await page.screenshot({ type: 'png' });
  if (stdinClosed || ffmpeg.exitCode !== null) break;
  const ok = ffmpeg.stdin.write(png);
  if (!ok) {
    await new Promise((r) => ffmpeg.stdin.once('drain', r));
  }
}
if (!stdinClosed && !ffmpeg.stdin.writableEnded) ffmpeg.stdin.end();
await ffmpegDone;
await browser.close();
console.log('Rendered:', outPath);