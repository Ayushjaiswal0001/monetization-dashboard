import type { NextApiRequest, NextApiResponse } from 'next';
import fs from 'fs';
import path from 'path';

/**
 * Compact 4-channel health strip data.
 * Every channel is resolved independently: one failing source never blanks the strip.
 */

export interface ChannelHealthRow {
  id: string;
  label: string;
  handle: string;
  lastPostDate: string;
  lastPostUrl: string | null;
  nextScheduled: string;
  authStatus: string;
  pendingDrafts: string;
  lastError: string;
  source: string;
}

interface DailyByteClip {
  timestamp?: string;
  date?: string;
  reel_permalink?: string;
  submitted?: boolean;
  campaign_title?: string;
}

const DAILYBYTE_STATE_URL =
  'https://raw.githubusercontent.com/vaishnavisinha400-tech/dailybyte-clipper/main/data/state.json';
const DAILYBYTE_RUNS_URL =
  'https://api.github.com/repos/vaishnavisinha400-tech/dailybyte-clipper/actions/workflows/clip_and_post.yml/runs?per_page=1';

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
      if (candidate.getTime() > now.getTime() && (!best || candidate.getTime() < best.getTime())) {
        best = candidate;
      }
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
    const file = path.join(process.cwd(), relative);
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
  } catch {
    return null;
  }
}

function countDrafts(dir: string): number | null {
  try {
    const full = path.join(process.cwd(), dir);
    if (!fs.existsSync(full)) return null;
    return fs.readdirSync(full).filter((name) => /\.(mp4|mov)$/i.test(name)).length;
  } catch {
    return null;
  }
}

async function githubFetch(url: string, token?: string): Promise<Response> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'monetization-dashboard-channel-health',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return fetch(url, { headers, cache: 'no-store' as never });
}

async function dailyByteChannel(): Promise<ChannelHealthRow> {
  const base: ChannelHealthRow = {
    id: 'dailybyte-clipnest',
    label: 'ClipNest · @thedailybyte__',
    handle: '@thedailybyte__',
    lastPostDate: NONE,
    lastPostUrl: null,
    nextScheduled: fmtNext(['30 8 * * *', '30 17 * * *']),
    authStatus: 'Unknown',
    pendingDrafts: NONE,
    lastError: NONE,
    source: 'github:dailybyte-clipper',
  };

  const token = process.env.GITHUB_TOKEN;
  try {
    const stateRes = await githubFetch(DAILYBYTE_STATE_URL, token);
    if (!stateRes.ok) throw new Error(`state HTTP ${stateRes.status}`);
    const state = (await stateRes.json()) as { posted_clips?: DailyByteClip[] };
    const clips = Array.isArray(state.posted_clips) ? state.posted_clips : [];
    const latest = clips[clips.length - 1];
    if (latest) {
      const when = latest.timestamp || latest.date;
      base.lastPostDate = when ? fmtUtc(new Date(when)) : NONE;
      base.lastPostUrl = latest.reel_permalink || null;
      base.pendingDrafts = '0';
      if (latest.submitted === false) {
        base.lastError = 'Content Rewards submit failed (login redirect / API 404)';
      }
      base.authStatus = base.lastError === NONE ? 'OK · Reel verified' : 'IG OK · CR session expired';
    } else {
      base.lastError = 'No posted clips in data/state.json';
    }

    try {
      const runsRes = await githubFetch(DAILYBYTE_RUNS_URL, token);
      if (runsRes.ok) {
        const runs = (await runsRes.json()) as {
          workflow_runs?: Array<{ id: number; status: string; conclusion: string | null }>;
        };
        const run = runs.workflow_runs?.[0];
        if (run && run.status === 'completed' && run.conclusion && run.conclusion !== 'success') {
          base.lastError = `Workflow run #${run.id} ${run.conclusion}`;
        }
      }
    } catch {
      // Workflow status is optional; keep the state-derived health.
    }
  } catch (error) {
    base.authStatus = 'State unavailable';
    base.lastError = error instanceof Error ? error.message : 'GitHub fetch failed';
  }
  return base;
}

function natkhatToonsChannel(): ChannelHealthRow {
  const row: ChannelHealthRow = {
    id: 'natkhat-toons',
    label: 'Natkhat Toons',
    handle: 'YouTube · @NatkhatToons-n5',
    lastPostDate: NONE,
    lastPostUrl: null,
    nextScheduled: fmtNext(['30 5 * * *', '30 17 * * *', '0 23 * * *']),
    authStatus: 'Unknown',
    pendingDrafts: NONE,
    lastError: NONE,
    source: 'state/format-decision-state.json',
  };
  try {
    const decision = readJson<Record<string, { lastPostedIST?: string; channel?: string; failed?: boolean; decisionTimestamp?: string }>>(
      'state/format-decision-state.json'
    );
    const entries = decision ? Object.values(decision) : [];
    const mine = entries.filter((e) => e && e.channel === 'natkhat-toons');
    const latest = mine[mine.length - 1];
    if (latest) {
      row.lastPostDate = latest.lastPostedIST || NONE;
      if (latest.failed) {
        row.authStatus = 'Needs check';
        row.lastError = `Format-decision run failed (${latest.decisionTimestamp || 'unknown time'})`;
      } else {
        row.authStatus = 'OK';
      }
    }
    const drafts = countDrafts('queue/natkhat-toons');
    row.pendingDrafts = drafts === null ? NONE : String(drafts);
  } catch (error) {
    row.lastError = error instanceof Error ? error.message : 'State read failed';
  }
  return row;
}

function hindiStoriesChannel(): ChannelHealthRow {
  const hasYtKey = Boolean(process.env.YOUTUBE_API_KEY || process.env.GOOGLE_API_KEY);
  return {
    id: 'hindi-stories',
    label: 'Hindi Stories',
    handle: 'YouTube · Hindi story channel',
    lastPostDate: NONE,
    lastPostUrl: null,
    nextScheduled: 'Not scheduled',
    authStatus: hasYtKey ? 'API key set · no poster wired' : 'Not configured',
    pendingDrafts: countDrafts('queue/hindi-stories') === null ? NONE : String(countDrafts('queue/hindi-stories')),
    lastError: 'No publishing automation wired for this channel',
    source: 'no state file',
  };
}

function backupChannel(): ChannelHealthRow {
  const hasIg = Boolean(process.env.INSTAGRAM_ACCESS_TOKEN || process.env.IG_ACCESS_TOKEN);
  const drafts = countDrafts('queue/clipnest');
  return {
    id: 'backup-clipnest7876',
    label: 'Backup · ClipNest7876',
    handle: 'Instagram · @clipnest7876',
    lastPostDate: NONE,
    lastPostUrl: null,
    nextScheduled: 'Not scheduled',
    authStatus: hasIg ? 'IG token present' : 'Not configured',
    pendingDrafts: drafts === null ? NONE : String(drafts),
    lastError: 'No per-channel post log; cron-publish has no confirmed posts',
    source: 'queue/state.json',
  };
}

export default async function handler(_req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store');
  const settled = await Promise.allSettled([
    dailyByteChannel(),
    Promise.resolve(natkhatToonsChannel()),
    Promise.resolve(hindiStoriesChannel()),
    Promise.resolve(backupChannel()),
  ]);
  const channels: ChannelHealthRow[] = settled.map((result, index) => {
    if (result.status === 'fulfilled') return result.value;
    const fallbackLabels = ['ClipNest · @thedailybyte__', 'Natkhat Toons', 'Hindi Stories', 'Backup · ClipNest7876'];
    return {
      id: `channel-${index + 1}`,
      label: fallbackLabels[index],
      handle: '',
      lastPostDate: NONE,
      lastPostUrl: null,
      nextScheduled: NONE,
      authStatus: 'Unavailable',
      pendingDrafts: NONE,
      lastError: 'Health check failed',
      source: 'error',
    };
  });
  res.status(200).json({ updatedAt: new Date().toISOString(), channels });
}
