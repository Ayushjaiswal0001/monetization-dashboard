import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const manifestsDir = path.join(root, 'queue', 'manifests');
const pools = {
  biohacker: path.join(root, 'tmp', 'backgrounds', 'biohacker'),
  nexus: path.join(root, 'tmp', 'backgrounds', 'nexus')
};
const cacheDir = path.join(root, 'tmp', 'backgrounds', 'cache');
fs.mkdirSync(manifestsDir, { recursive: true });
fs.mkdirSync(cacheDir, { recursive: true });

const templates = {
  biohacker: [
    ['Circadian Drift', 'HUMAN HARDWARE', 'Why does your cortisol spike at 6 AM even before your alarm?', 'CORTISOL PULSE', 'Built-in clock', ['human', 'biology', 'morning']],
    ['Octopus Reflex', 'CREATURE DECODE', 'Octopus arms solve mazes without asking the central brain.', '9-BRAIN LOOP', 'Distributed nerves', ['creature', 'ocean', 'macro']],
    ['Cold Shock', 'HUMAN VS NATURE', 'Ninety seconds of cold water shifts blood flow away from your gut.', 'COLD RESET', 'Vagus response', ['human', 'water', 'nature']]
  ],
  nexus: [
    ['DNS Blackout', 'WHAT-IF HISTORY', 'What happens when BGP routes drop across three continents?', 'ROUTE VOID', 'Packet freeze', ['server', 'network', 'city']],
    ['Tape Vaults', 'SYSTEMS & MONEY', 'Cold magnetic tape still outlasts SSDs in dark archives.', 'TAPE ERA', 'Offline durability', ['hardware', 'archive', 'dark']],
    ['Grid Lag', 'CURIOSITY LOOP', 'A two-hertz frequency dip forces substations to shed load.', 'GRID DIP', 'Load balance', ['power', 'grid', 'night']]
  ]
};

const channel = (process.env.CHANNEL || 'biohacker').toLowerCase();
const count = Number(process.env.BATCH_COUNT || 25);
const list = templates[channel] || templates.biohacker;
const poolFiles = fs.existsSync(pools[channel])
  ? fs.readdirSync(pools[channel]).filter(f => /\.(jpg|jpeg|png)$/i.test(f) && !/^scene_\d+_\d+\./i.test(f))
  : [];

const ledgerPath = path.join(root, 'tmp', 'batch_ledger.jsonl');
const seen = new Set(fs.existsSync(ledgerPath) ? fs.readFileSync(ledgerPath, 'utf8').split(/\r?\n/).filter(Boolean).map(l => JSON.parse(l).id) : []);

for (let i = 0; i < count; i++) {
  const [title, genre, hook, strip, sub, tags] = list[i % list.length];
  const id = `${channel}-${String(i + 1).padStart(4, '0')}`;
  const beats = [0, 1, 2].map(b => {
    const key = crypto.createHash('sha256').update(`${channel}:${tags[b % tags.length]}:${i % 7}`).digest('hex').slice(0, 12);
    const cached = path.join(cacheDir, `${channel}_${key}.jpg`);
    if (!fs.existsSync(cached) && poolFiles.length) {
      const src = path.join(pools[channel], poolFiles[(i * 3 + b) % poolFiles.length]);
      execFileSync('ffmpeg', ['-y', '-i', src, '-vf', 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920', '-frames:v', '1', '-update', '1', '-q:v', '3', cached], { stdio: 'pipe' });
    }
    return { act: `0${b + 1} // BEAT`, speak: hook, strip, sub, tags, bgPath: cached };
  });
  const manifest = { id, channel, title, genre, voice: 'en-US-AndrewNeural', beats };
  fs.writeFileSync(path.join(manifestsDir, `${id}.json`), JSON.stringify(manifest, null, 2));
  if (!seen.has(id)) fs.appendFileSync(ledgerPath, JSON.stringify({ id, channel, createdAt: new Date().toISOString() }) + '\n');
}
console.log('Generated manifests:', count, 'for', channel);
