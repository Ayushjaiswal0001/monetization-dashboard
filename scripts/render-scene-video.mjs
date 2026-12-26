import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const WIDTH = 1080;
const HEIGHT = 1920;
const FPS = 30;
const DURATION_SEC = 6;
const TOTAL_FRAMES = FPS * DURATION_SEC;

const payload = {
  tag: 'NEXUSNODE // 03',
  headline: ['Ship real', 'motion videos', 'in pure code.'],
  accentWord: 'motion',
  cardTitle: 'Pipeline Status',
  cardLines: [
    'Playwright deterministic capture',
    'H.264 yuv420p @ 30fps',
    'Zero drawtext fallback'
  ],
  footer: 'READY FOR QUEUE'
};

const headlineHtml = payload.headline
  .map((line, i) => {
    const colored = line.replace(
      new RegExp('(' + payload.accentWord + ')', 'i'),
      '<span class="accent">$1</span>'
    );
    return '<div class="line"><span id="line-' + i + '">' + colored + '</span></div>';
  })
  .join('');

const rowsHtml = payload.cardLines
  .map(
    (text, i) =>
      '<div class="row" id="row-' +
      i +
      '"><div class="check">OK</div><div>' +
      text +
      '</div></div>'
  )
  .join('');

const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden;
    background: #F4F6FA;
    font-family: 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif;
    color: #0F172A;
    position: relative;
  }
  #grid {
    position: absolute; inset: -60px;
    background-image: radial-gradient(#CBD5E1 2.2px, transparent 2.2px);
    background-size: 48px 48px;
    opacity: 0.7;
  }
  .wrap {
    position: relative; z-index: 2;
    width: 100%; height: 100%;
    padding: 150px 84px 120px;
    display: flex; flex-direction: column; justify-content: space-between;
  }
  .mono {
    font-family: 'Cascadia Mono', 'Consolas', monospace;
    font-size: 26px; letter-spacing: 0.14em; color: #2563EB;
    font-weight: 700; text-transform: uppercase;
  }
  .pill {
    display: inline-flex; align-items: center; gap: 14px;
    background: #EFF6FF; border: 2px solid #BFDBFE;
    padding: 14px 26px; border-radius: 999px;
    width: fit-content;
  }
  .dot { width: 14px; height: 14px; border-radius: 50%; background: #2563EB; }
  .headline {
    margin-top: 48px;
    font-size: 108px; font-weight: 800; line-height: 1.03; letter-spacing: -0.04em;
  }
  .line { overflow: hidden; }
  .line span { display: inline-block; transform: translateY(120%); }
  .accent { color: #2563EB; }
  .card {
    background: #FFFFFF;
    border-radius: 36px;
    padding: 52px;
    box-shadow: 0 30px 70px rgba(15, 23, 42, 0.08), 0 4px 16px rgba(15, 23, 42, 0.04);
    border: 2px solid #E2E8F0;
    transform: translateY(60px);
    opacity: 0;
  }
  .card-title {
    font-size: 34px; font-weight: 700; margin-bottom: 32px;
    display: flex; justify-content: space-between; align-items: center;
  }
  .row {
    display: flex; align-items: center; gap: 22px;
    padding: 22px 0; border-top: 2px solid #F1F5F9;
    font-size: 32px; font-weight: 500; color: #334155;
    opacity: 0; transform: translateX(-20px);
  }
  .check {
    width: 42px; height: 42px; border-radius: 12px;
    background: #DCFCE7; color: #16A34A;
    display: grid; place-items: center; font-size: 26px; font-weight: 900;
    flex-shrink: 0;
  }
  .progress-track {
    width: 100%; height: 12px; background: #E2E8F0; border-radius: 99px; overflow: hidden;
    margin-top: 36px;
  }
  .progress-fill { width: 0%; height: 100%; background: #2563EB; border-radius: 99px; }
  .footer {
    display: flex; justify-content: space-between; align-items: center;
    font-family: 'Cascadia Mono', 'Consolas', monospace;
    font-size: 24px; color: #64748B; letter-spacing: 0.08em;
  }
</style>
</head>
<body>
  <div id="grid"></div>
  <div class="wrap">
    <div>
      <div class="pill" id="pill"><div class="dot"></div><span class="mono">${payload.tag}</span></div>
      <div class="headline">${headlineHtml}</div>
    </div>

    <div class="card" id="card">
      <div class="card-title">
        <span>${payload.cardTitle}</span>
        <span class="mono" style="color:#16A34A;font-size:22px;">LIVE</span>
      </div>
      ${rowsHtml}
      <div class="progress-track"><div class="progress-fill" id="bar"></div></div>
    </div>

    <div class="footer">
      <span>${payload.footer}</span>
      <span id="timer">00:00 / 00:06</span>
    </div>
  </div>

  <script>
    function easeOut(t) {
      var x = Math.min(1, Math.max(0, t));
      return 1 - Math.pow(1 - x, 3);
    }

    window.__renderFrame = function(t) {
      var gx = (t * 28) % 48;
      var gy = (t * 18) % 48;
      document.getElementById('grid').style.transform = 'translate(' + gx + 'px, ' + gy + 'px)';

      for (var i = 0; i < 3; i++) {
        var p = easeOut((t - (0.15 + i * 0.22)) / 0.55);
        var el = document.getElementById('line-' + i);
        el.style.transform = 'translateY(' + ((1 - p) * 120) + '%)';
      }

      var cardP = easeOut((t - 0.9) / 0.65);
      var card = document.getElementById('card');
      card.style.opacity = String(cardP);
      card.style.transform = 'translateY(' + ((1 - cardP) * 60) + 'px)';

      for (var j = 0; j < 3; j++) {
        var rp = easeOut((t - (1.55 + j * 0.45)) / 0.45);
        var row = document.getElementById('row-' + j);
        row.style.opacity = String(rp);
        row.style.transform = 'translateX(' + ((1 - rp) * -20) + 'px)';
      }

      var barP = Math.min(1, t / ${DURATION_SEC});
      document.getElementById('bar').style.width = (barP * 100).toFixed(2) + '%';
      var sec = String(Math.floor(t)).padStart(2, '0');
      document.getElementById('timer').textContent = '00:' + sec + ' / 00:0${DURATION_SEC}';
    };
  </script>
</body>
</html>`;

const outDir = path.resolve('tmp');
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, 'clean-tech-demo.mp4');

const ffmpegBin = process.env.FFMPEG_BIN || 'ffmpeg';
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'load' });

const ffmpeg = spawn(ffmpegBin, [
  '-y',
  '-f', 'image2pipe',
  '-vcodec', 'png',
  '-r', String(FPS),
  '-i', '-',
  '-f', 'lavfi',
  '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
  '-t', String(DURATION_SEC),
  '-c:v', 'libx264',
  '-pix_fmt', 'yuv420p',
  '-preset', 'fast',
  '-crf', '20',
  '-c:a', 'aac',
  '-shortest',
  '-movflags', '+faststart',
  outPath
], { stdio: ['pipe', 'ignore', 'inherit'] });

for (let frame = 0; frame < TOTAL_FRAMES; frame++) {
  const t = frame / FPS;
  await page.evaluate((time) => window.__renderFrame(time), t);
  const png = await page.screenshot({ type: 'png' });
  ffmpeg.stdin.write(png);
}

ffmpeg.stdin.end();
await new Promise((resolve, reject) => {
  ffmpeg.on('close', (code) => (code === 0 ? resolve() : reject(new Error('ffmpeg exited ' + code))));
});
await browser.close();

console.log('Rendered:', outPath);