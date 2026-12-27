import type { NextApiRequest, NextApiResponse } from 'next';

/**
 * Compact 4-channel health strip data.
 *
 * Reads ONLY sources inside Ayushjaiswal0001/monetization-dashboard.
 * Next.js does not ship state/ or queue/ into the serverless bundle, so
 * next.config.js builds a small snapshot of those local files at build time
 * (env.CHANNEL_HEALTH_SNAPSHOT) and this route reads that snapshot.
 * If the snapshot is missing, rows say so instead of faking zeros.
 *
 * Row states:
 *   ok        - live post log found
 *   failed    - a run recorded a failure (see lastError)
 *   not_wired - no render/publish pipeline for this channel in this repo
 *   no_data   - pipeline exists but no post log is recorded (yet)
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

interface DecisionEntry {
  lastPostedIST?: string;
  channel?: string;
  failed?: boolean;
  decisionTimestamp?: string;
  status?: string;
  videoId?: string;
  postUrl?: string;
  title?: string;
  authStatus?: string;
  lastError?: string;
}

interface HealthSnapshot {
  builtAt?: string;
  error?: string;
  decisionState?: Record<string, DecisionEntry> | null;
  drafts?: Record<string, number | null>;
  episodes?: Record<string, number | null>;
}

const NONE = '—';

function readSnapshot(): HealthSnapshot {
  try {
    return JSON.parse(process.env.CHANNEL_HEALTH_SNAPSHOT || '{}') as HealthSnapshot;
  } catch {
    return {};
  }
}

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

function draftsLabel(snapshot: HealthSnapshot, dir: string): string {
  if (!snapshot.drafts) return 'snapshot missing';
  const mp4 = snapshot.drafts[dir];
  const episodes = snapshot.episodes ? snapshot.episodes[dir] || 0 : 0;
  if (mp4 === null || mp4 === undefined) {
    return episodes > 0 ? `${episodes} episode manifest${episodes === 1 ? '' : 's'}` : '0 (no queue folder)';
  }
  if (episodes > 0) return `${mp4} mp4, ${episodes} episode manifest${episodes === 1 ? '' : 's'} in ${dir}`;
  return mp4 === 0 ? '0 drafts' : `${mp4} draft${mp4 === 1 ? '' : 's'} in ${dir}`;
}

/**
 * ClipNest (@thedailybyte__). Its post log lives outside this repo; this
 * dashboard is not allowed to read that repository, so the row says so.
 */
function clipnestChannel(snapshot: HealthSnapshot): ChannelHealthRow {
  const drafts = snapshot.drafts && snapshot.drafts['queue/clipnest'];
  return {
    id: 'clipnest',
    label: 'ClipNest · @thedailybyte__',
    handle: '@thedailybyte__',
    state: 'not_wired',
    lastPostDate: 'no_data',
    lastPostUrl: null,
    nextScheduled: 'not wired',
    authStatus: 'not_wired',
    pendingDrafts: typeof drafts === 'number' ? String(drafts) : NONE,
    lastError: 'No post log inside monetization-dashboard; ClipNest publishing is not wired here',
    source: 'monetization-dashboard only',
  };
}

/** Natkhat Toons (YouTube). Driven by scripts/format-decision-engine.mjs. */
function natkhatToonsChannel(snapshot: HealthSnapshot): ChannelHealthRow {
  const row: ChannelHealthRow = {
    id: 'natkhat-toons',
    label: 'Natkhat Toons',
    handle: 'YouTube · @NatkhatToons-n5',
    state: 'no_data',
    lastPostDate: NONE,
    lastPostUrl: null,
    nextScheduled: fmtNext(['30 5 * * *', '30 17 * * *', '0 23 * * *']),
    authStatus: 'Not configured',
    pendingDrafts: draftsLabel(snapshot, 'queue/natkhat-toons'),
    lastError: NONE,
    source: 'state/format-decision-state.json (build snapshot)',
  };
  const decisionState = snapshot.decisionState;
  if (!decisionState) {
    row.lastError = 'state/format-decision-state.json was not in the build snapshot';
    return row;
  }
  const mine = Object.values(decisionState).filter((entry) => entry && entry.channel === 'natkhat-toons');
  const latest = mine[mine.length - 1];
  if (!latest) {
    row.lastError = 'state/format-decision-state.json has no natkhat-toons entry';
    return row;
  }
  row.lastPostDate = latest.lastPostedIST || NONE;
  const postUrl = latest.postUrl || (latest.videoId ? `https://www.youtube.com/watch?v=${latest.videoId}` : null);
  if (latest.failed) {
    row.state = 'failed';
    row.authStatus = latest.authStatus || 'Publish route not configured';
    row.lastError = latest.lastError || `Publish trigger got no confirmation ID: /api/instagram-publish returned HTTP 503 (publishing not configured). Recorded ${latest.decisionTimestamp || 'unknown time'}`;
  } else if (postUrl) {
    row.state = 'ok';
    row.authStatus = 'OK';
    row.lastPostUrl = postUrl;
    row.lastError = NONE;
  } else {
    row.state = 'no_data';
    row.lastError = 'Latest natkhat-toons record has no confirmed post URL';
  }
  return row;
}

function hindiStoriesChannel(snapshot: HealthSnapshot): ChannelHealthRow {
  const hasDraftsDir = Boolean(
    snapshot.drafts && (snapshot.drafts['queue/hindi-stories'] ?? 0) > 0 || snapshot.episodes && (snapshot.episodes['queue/hindi-stories'] ?? 0) > 0
  );
  return {
    id: 'hindi-stories',
    label: 'Hindi Stories',
    handle: 'YouTube · Hindi story channel',
    state: 'not_wired',
    lastPostDate: 'no_data',
    lastPostUrl: null,
    nextScheduled: 'not wired',
    authStatus: 'not_wired',
    pendingDrafts: draftsLabel(snapshot, 'queue/hindi-stories'),
    lastError: hasDraftsDir
      ? 'Drafts exist, but no render or publish pipeline is wired for this channel'
      : 'No render or publish pipeline and no queue folder for this channel',
    source: hasDraftsDir ? 'queue/hindi-stories' : 'queue/hindi-stories (missing)',
  };
}

function clipnest7876Channel(snapshot: HealthSnapshot): ChannelHealthRow {
  return {
    id: 'clipnest-7876',
    label: 'ClipNest 7876',
    handle: 'Instagram · @clipnest7876',
    state: 'not_wired',
    lastPostDate: 'no_data',
    lastPostUrl: null,
    nextScheduled: 'not wired',
    authStatus: 'not_wired',
    pendingDrafts: draftsLabel(snapshot, 'queue/clipnest'),
    lastError: 'No confirmed posts recorded; cron-publish has no post log for @clipnest7876 in this repo',
    source: 'queue/clipnest',
  };
}

export default async function handler(_req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store');
  const snapshot = readSnapshot();
  const runners: Array<() => ChannelHealthRow> = [
    () => clipnestChannel(snapshot),
    () => natkhatToonsChannel(snapshot),
    () => hindiStoriesChannel(snapshot),
    () => clipnest7876Channel(snapshot),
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
  res.status(200).json({ updatedAt: new Date().toISOString(), snapshotBuiltAt: snapshot.builtAt || null, channels });
}
