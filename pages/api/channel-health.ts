import type { NextApiRequest, NextApiResponse } from 'next';
import fs from 'fs';
import path from 'path';

/**
 * Compact 4-channel health strip data.
 *
 * Reads ONLY sources inside Ayushjaiswal0001/monetization-dashboard
 * (state/ and queue/ folders). It never calls another GitHub repository.
 * Each row states clearly what is wired and what is not:
 *   ok        - live post log found
 *   failed    - a run recorded a failure (see lastError)
 *   not_wired - no render/publish pipeline for this channel in this repo
 *   no_data   - pipeline exists but no post log is recorded
 */

export type ChannelHealthState = 'ok' | 'failed' | 'not_wired' | 'no_data';

export interface ChannelHealthRow {
  id: string;
  label: string;
  handle: string;
  state: ChannelHealthState;
  lastPostDate: string;
  lastPostUrl: string | null;
  nextScheduled: string;
  authStatus: string;
  pendingDrafts: string;
  lastError: string;
  source: string;
}

const NONE = '—';

function fmtUtc(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())} UTC`;
}

/** Next fire time (UTC) for simple "M H1,H2 * * *" cron expressions. */
function nextFromCron(expr: string, now = new Date()): Date | null {
  const parts = expr.trim().split(/\s+/);
  if (parts.length < 2 || parts[2] !== '*' || parts[3] !== '*' || parts[4] !== '*') return null;
  const minute = Number(parts[0]);
  const hours = parts[1].split(',').map(Number);
  if (!Number.isFinite(minute) || hours.some((h) => !Number.isFinite(h))) return null;
  let best: Date | null = null;
  for (let dayOffset = 0; dayOffset <= 1; dayOffset += 1) {
    for (const hour of hours) {
      const candidate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + dayOffset, hour, minute, 0));
      if (candidate.getTime() > now.getTime() && (!best || candidate.getTime() < best.getTime())) best = candidate;
    }
  }
  return best;
}

function fmtNext(crons: string[]): string {
  const now = new Date();
  const times = crons
    .map((cron) => nextFromCron(cron, now))
    .filter((d): d is Date => d !== null)
    .sort((a, b) => a.getTime() - b.getTime());
  return times.length ? fmtUtc(times[0]) : 'Not scheduled';
}

function readJson<T>(relative: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(path.join(process.cwd(), relative), 'utf8')) as T;
  } catch {
    return null;
  }
}

/** Count video drafts in a local queue folder. Returns null when the folder does not exist. */
function countDrafts(dir: string): number | null {
  try {
    const full = path.join(process.cwd(), dir);
    if (!fs.existsSync(full)) return null;
    return fs.readdirSync(full).filter((name) => /\.(mp4|mov)$/i.test(name)).length;
  } catch {
    return null;
  }
}

function draftsLabel(dir: string, emptySuffix: string): string {
  const count = countDrafts(dir);
  if (count === null) return '0 (no queue folder)';
  return count === 0 ? `0${emptySuffix ? ` ${emptySuffix}` : ''}` : `${count} draft${count === 1 ? '' : 's'} in ${dir}`;
}

/**
 * ClipNest (@thedailybyte__). Its post log lives outside this repo; this
 * dashboard is not allowed to read that repository, so the row says so.
 */
function clipnestChannel(): ChannelHealthRow {
  const drafts = countDrafts('queue/clipnest');
  return {
    id: 'clipnest',
    label: 'ClipNest · @thedailybyte__',
    handle: '@thedailybyte__',
    state: 'not_wired',
    lastPostDate: 'no_data',
    lastPostUrl: null,
    nextScheduled: 'not wired',
    authStatus: 'not_wired',
    pendingDrafts: drafts === null ? NONE : String(drafts),
    lastError: 'No post log inside monetization-dashboard; ClipNest publishing is not wired here',
    source: 'monetization-dashboard only',
  };
}

/** Natkhat Toons (YouTube). Driven by scripts/format-decision-engine.mjs. */
function natkhatToonsChannel(): ChannelHealthRow {
  const row: ChannelHealthRow = {
    id: 'natkhat-toons',
    label: 'Natkhat Toons',
    handle: 'YouTube · @NatkhatToons-n5',
    state: 'no_data',
    lastPostDate: NONE,
    lastPostUrl: null,
    nextScheduled: fmtNext(['30 5 * * *', '30 17 * * *', '0 23 * * *']),
    authStatus: 'Not configured',
    pendingDrafts: draftsLabel('queue/natkhat-toons', 'drafts'),
    lastError: NONE,
    source: 'state/format-decision-state.json',
  };
  try {
    const decision = readJson<Record<string, { lastPostedIST?: string; channel?: string; failed?: boolean; decisionTimestamp?: string }>>(
      'state/format-decision-state.json'
    );
    const entries = decision ? Object.values(decision) : [];
    const mine = entries.filter((entry) => entry && entry.channel === 'natkhat-toons');
    const latest = mine[mine.length - 1];
    if (!latest) {
      row.lastError = decision
        ? 'state/format-decision-state.json has no natkhat-toons entry'
        : 'state/format-decision-state.json not found in the runtime bundle';
      return row;
    }
    row.lastPostDate = latest.lastPostedIST || NONE;
    if (latest.failed) {
      row.state = 'failed';
      row.authStatus = 'Publish route not configured';
      row.lastError = `Publish trigger got no confirmation ID: /api/instagram-publish returned HTTP 503 (publishing not configured). Recorded ${latest.decisionTimestamp || 'unknown time'}`;
    } else {
      row.state = 'ok';
      row.authStatus = 'OK';
    }
  } catch (error) {
    row.state = 'no_data';
    row.lastError = error instanceof Error ? error.message : 'State read failed';
  }
  return row;
}

function hindiStoriesChannel(): ChannelHealthRow {
  const hasDraftsDir = countDrafts('queue/hindi-stories') !== null;
  return {
    id: 'hindi-stories',
    label: 'Hindi Stories',
    handle: 'YouTube · Hindi story channel',
    state: 'not_wired',
    lastPostDate: 'no_data',
    lastPostUrl: null,
    nextScheduled: 'not wired',
    authStatus: 'not_wired',
    pendingDrafts: draftsLabel('queue/hindi-stories', 'drafts'),
    lastError: hasDraftsDir
      ? 'Drafts exist, but no render or publish pipeline is wired for this channel'
      : 'No render or publish pipeline and no queue folder for this channel',
    source: hasDraftsDir ? 'queue/hindi-stories' : 'queue/hindi-stories (missing)',
  };
}

function clipnest7876Channel(): ChannelHealthRow {
  return {
    id: 'clipnest-7876',
    label: 'ClipNest 7876',
    handle: 'Instagram · @clipnest7876',
    state: 'not_wired',
    lastPostDate: 'no_data',
    lastPostUrl: null,
    nextScheduled: 'not wired',
    authStatus: 'not_wired',
    pendingDrafts: draftsLabel('queue/clipnest', 'drafts'),
    lastError: 'No confirmed posts recorded; cron-publish has no post log for @clipnest7876 in this repo',
    source: 'queue/clipnest',
  };
}

export default async function handler(_req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store');
  const runners: Array<() => ChannelHealthRow> = [
    clipnestChannel,
    natkhatToonsChannel,
    hindiStoriesChannel,
    clipnest7876Channel,
  ];
  const fallbackLabels = ['ClipNest · @thedailybyte__', 'Natkhat Toons', 'Hindi Stories', 'ClipNest 7876'];
  const fallbackIds = ['clipnest', 'natkhat-toons', 'hindi-stories', 'clipnest-7876'];
  const channels: ChannelHealthRow[] = runners.map((run, index) => {
    try {
      return run();
    } catch {
      return {
        id: fallbackIds[index],
        label: fallbackLabels[index],
        handle: '',
        state: 'no_data',
        lastPostDate: 'no_data',
        lastPostUrl: null,
        nextScheduled: NONE,
        authStatus: NONE,
        pendingDrafts: NONE,
        lastError: 'Health check failed for this row',
        source: 'error',
      };
    }
  });
  res.status(200).json({ updatedAt: new Date().toISOString(), channels });
}
