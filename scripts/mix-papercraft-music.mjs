import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const outDir = path.resolve('tmp');
const ffmpegBin = process.env.FFMPEG_BIN || 'ffmpeg';
const ffprobeBin = ffmpegBin.replace(/ffmpeg(\.exe)?$/i, 'ffprobe$1');

const videoIn = path.join(outDir, 'papercraft-demo.mp4');
const voiceIn = path.join(outDir, 'paper_voiceover.wav');
const fallbackVoiceIn = path.join(outDir, 'paper_en_voiceover.wav');
const voiceTrack = fs.existsSync(voiceIn) ? voiceIn : fallbackVoiceIn;

if (!fs.existsSync(videoIn)) throw new Error(`Missing ${videoIn}`);
if (!fs.existsSync(voiceTrack)) throw new Error(`Missing ${voiceTrack}`);

const probe = JSON.parse(execFileSync(ffprobeBin, ['-v', 'quiet', '-print_format', 'json', '-show_format', videoIn], { encoding: 'utf8' }));
const dur = Math.max(5, Number(probe.format.duration || 13.5) + 0.4);

const userMusic = process.env.MUSIC_FILE && fs.existsSync(process.env.MUSIC_FILE) ? process.env.MUSIC_FILE : null;
const bedWav = path.join(outDir, 'paper_bed.wav');

if (userMusic) {
  execFileSync(ffmpegBin, [
    '-y', '-stream_loop', '-1', '-i', userMusic,
    '-t', String(dur),
    '-af', 'highpass=f=80,lowpass=f=4200,volume=-16dB',
    '-ar', '44100', '-ac', '2', bedWav
  ], { stdio: 'inherit' });
} else {
  // Simple, rock-solid procedural pulse + warm pad (no mod() parser quirks)
  const fadeOutSt = Math.max(0, dur - 0.8).toFixed(2);
  const graph = [
    `aevalsrc=0.14*sin(2*PI*110*t)*(0.5+0.5*sin(2*PI*2*t)):s=44100:d=${dur.toFixed(2)}[bass];`,
    `aevalsrc=0.06*sin(2*PI*440*t)*(0.5+0.5*sin(2*PI*4*t)):s=44100:d=${dur.toFixed(2)}[pluck];`,
    `[bass][pluck]amix=inputs=2:weights=1 0.7:normalize=0,lowpass=f=2600,highpass=f=70,afade=t=in:d=0.4,afade=t=out:st=${fadeOutSt}:d=0.8[bed]`
  ].join('');
  execFileSync(ffmpegBin, [
    '-y', '-filter_complex', graph, '-map', '[bed]',
    '-ar', '44100', '-ac', '2', bedWav
  ], { stdio: 'inherit' });
}

const mixedWav = path.join(outDir, 'paper_voice_music_mix.wav');
const filter = [
  '[0:a]aformat=sample_fmts=fltp:channel_layouts=stereo,volume=1.0[voice];',
  '[1:a]aformat=sample_fmts=fltp:channel_layouts=stereo,volume=-18dB[bed];',
  '[bed][voice]sidechaincompress=threshold=0.045:ratio=6:attack=15:release=260:makeup=1.15[ducked];',
  '[voice][ducked]amix=inputs=2:duration=first:weights=1.25 0.75:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=9[out]'
].join('');

execFileSync(ffmpegBin, [
  '-y', '-i', voiceTrack, '-i', bedWav,
  '-filter_complex', filter, '-map', '[out]',
  '-ar', '44100', '-ac', '2', mixedWav
], { stdio: 'inherit' });

const outMp4 = path.join(outDir, 'papercraft-demo-music.mp4');
execFileSync(ffmpegBin, [
  '-y', '-i', videoIn, '-i', mixedWav,
  '-map', '0:v:0', '-map', '1:a:0',
  '-c:v', 'copy',
  '-c:a', 'aac', '-b:a', '192k',
  '-shortest', '-movflags', '+faststart',
  outMp4
], { stdio: 'inherit' });

if (process.argv.includes('--replace')) {
  fs.copyFileSync(outMp4, videoIn);
  console.log('Replaced:', videoIn);
} else {
  console.log('Rendered:', outMp4);
}