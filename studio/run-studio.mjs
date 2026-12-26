#!/usr/bin/env node
/**
 * 2D Animation Studio orchestrator.
 *
 * Usage:
 *   node studio/run-studio.mjs --channel nexusnode --format short
 *   node studio/run-studio.mjs --channel clipnest7876 --format short --topic "peel garlic fast"
 *
 * Runs strictly in order: Director -> Audio -> Executor -> Critic.
 * A lockfile (studio/.studio.lock) stops two renders from overlapping on 8 GB RAM.
 * Output: studio/jobs/<job_id>/04_render.mp4 + 05_critic_report.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ensureDir, readJson, writeJson } from './media.mjs';

const STUDIO_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(STUDIO_DIR, '..');
const JOBS_DIR = path.join(STUDIO_DIR, 'jobs');
const LOCK_PATH = path.join(STUDIO_DIR, '.studio.lock');

const CHANNELS = ['nexusnode', 'academic_biohacker', 'natkhat_toons', 'clipnest7876'];
const ALIASES = {
  nexus: 'nexusnode', nexus_node: 'nexusnode',
  biohacker: 'academic_biohacker', academic: 'academic_biohacker', academicbiohacker: 'academic_biohacker',
  natkhat: 'natkhat_toons', toons: 'natkhat_toons', natkhattoons: 'natkhat_toons',
  clipnest: 'clipnest7876',
};

function parseArgs(argv) {
  const out = { channel: null, format: 'short', topic: '', job: null, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--channel' || a === '-c') out.channel = argv[++i];
    else if (a === '--format' || a === '-f') out.format = String(argv[++i] || 'short').toLowerCase();
    else if (a === '--topic') out.topic = String(argv[++i] || '');
    else if (a === '--job') out.job = argv[++i];
    else if (a === '--help' || a === '-h') out.help = true;
    else throw new Error(`Unknown argument: ${a}`);
  }
  return out;
}

function normalizeChannel(input) {
  const key = String(input || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  return ALIASES[key] || (CHANNELS.includes(key) ? key : null);
}

function usage() {
  console.log('Usage: node studio/run-studio.mjs --channel <name> --format short|long [--topic "..."] [--job <dir>]');
  console.log('Channels:', CHANNELS.join(', '));
  console.log('Stages: director -> audio -> executor -> critic (sequential, lock-protected)');
}

function pidAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function acquireLock(jobId) {
  ensureDir(STUDIO_DIR);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = fs.openSync(LOCK_PATH, 'wx');
      fs.writeSync(fd, JSON.stringify({ pid: process.pid, jobId, startedAt: new Date().toISOString() }));
      fs.closeSync(fd);
      return;
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
      let info = null;
      try { info = JSON.parse(fs.readFileSync(LOCK_PATH, 'utf8')); } catch { /* corrupt lock */ }
      const ageMs = info && info.startedAt ? Date.now() - Date.parse(info.startedAt) : Number.POSITIVE_INFINITY;
      const alive = info && Number.isFinite(info.pid) ? pidAlive(info.pid) : false;
      if (!alive || ageMs > 3 * 60 * 60 * 1000) {
        console.log(`[studio] removing stale lock (${info && info.pid ? `pid ${info.pid}` : 'unknown pid'})`);
        fs.rmSync(LOCK_PATH, { force: true });
        continue;
      }
      throw new Error(`Another studio render is running (job ${info.jobId || '?'}, pid ${info.pid}). Wait for it to finish. Lock: ${LOCK_PATH}`);
    }
  }
  throw new Error('Could not acquire studio lock.');
}

function releaseLock() {
  try {
    const info = JSON.parse(fs.readFileSync(LOCK_PATH, 'utf8'));
    if (info.pid === process.pid) fs.rmSync(LOCK_PATH, { force: true });
  } catch { /* ignore */ }
}

function timestamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) { usage(); return; }
  const channel = normalizeChannel(opts.channel);
  if (!channel) throw new Error(`Unknown channel: ${opts.channel || '(missing)'}. Valid: ${CHANNELS.join(', ')}`);
  if (!['short', 'long'].includes(opts.format)) throw new Error('--format must be short or long.');

  const jobId = opts.job ? path.basename(path.resolve(opts.job)) : `${channel}_${opts.format}_${timestamp()}`;
  const jobDir = opts.job ? path.resolve(opts.job) : path.join(JOBS_DIR, jobId);

  acquireLock(jobId);
  const release = () => releaseLock();
  process.on('exit', release);
  process.on('SIGINT', () => { release(); process.exit(130); });
  process.on('SIGTERM', () => { release(); process.exit(143); });

  try {
    ensureDir(jobDir);
    const meta = {
      jobId, channel, format: opts.format, topic: opts.topic,
      startedAt: new Date().toISOString(),
      stages: {},
    };
    writeJson(path.join(jobDir, 'job.json'), meta);

    console.log('=== 2D Animation Studio ===');
    console.log(`Job: ${jobId}`);
    console.log(`Dir: ${jobDir}`);

    const stages = [
      { name: 'director', script: 'director.mjs', extra: ['--channel', channel, '--format', opts.format, ...(opts.topic ? ['--topic', opts.topic] : [])] },
      { name: 'audio', script: 'audio.mjs', extra: [] },
      { name: 'executor', script: 'executor.mjs', extra: [] },
      { name: 'critic', script: 'critic.mjs', extra: [] },
    ];

    for (const stage of stages) {
      const startedAt = Date.now();
      console.log(`\n--- Stage: ${stage.name} ---`);
      const r = spawnSync(process.execPath, [path.join(STUDIO_DIR, 'agents', stage.script), '--job', jobDir, ...stage.extra], {
        cwd: ROOT, stdio: 'inherit',
        env: { ...process.env, STUDIO_JOB_DIR: jobDir, STUDIO_CHANNEL: channel, STUDIO_FORMAT: opts.format, STUDIO_TOPIC: opts.topic },
        timeout: 1800000,
      });
      const ok = r.status === 0;
      meta.stages[stage.name] = { ok, exitCode: r.status, seconds: Number(((Date.now() - startedAt) / 1000).toFixed(1)) };
      writeJson(path.join(jobDir, 'job.json'), meta);
      if (!ok) {
        console.error(`\n[studio] Stage ${stage.name} FAILED (exit ${r.status}). Later stages are blocked.`);
        process.exitCode = 1;
        return;
      }
    }

    const reportPath = path.join(jobDir, '05_critic_report.json');
    const report = readJson(reportPath);
    meta.finishedAt = new Date().toISOString();
    meta.status = report.status;
    meta.render = path.join(jobDir, '04_render.mp4');
    meta.uploadBlocked = report.status !== 'PASS';
    writeJson(path.join(jobDir, 'job.json'), meta);

    console.log('\n=== Studio result ===');
    console.log(`Status: ${report.status}`);
    console.log(`Render: ${path.relative(ROOT, path.join(jobDir, '04_render.mp4'))}`);
    console.log(`Report: ${path.relative(ROOT, reportPath)}`);
    if (report.status !== 'PASS') {
      console.error('Upload blocked. Fix the failed stage: ' + (report.failedStage || 'unknown'));
      process.exitCode = 1;
    }
  } finally {
    releaseLock();
  }
}

main().catch((err) => {
  console.error(`studio failed: ${err.message}`);
  process.exitCode = 1;
});
