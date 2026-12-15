import { NextApiRequest, NextApiResponse } from 'next';
import {
  claimDueInstagramReels,
  ContentScheduleRow,
  getDueScheduleBlockers,
  updateContentSchedule
} from '../../../lib/content-schedule-store';

const MAX_ATTEMPTS = 12;

interface GraphResponse {
  id?: string;
  status_code?: string;
  error?: { code?: number };
}

interface JobResult {
  id: string;
  status: 'posted' | 'processing' | 'failed';
  reason?: string;
}

function graphUrl(host: string, version: string, path: string): URL {
  return new URL(`/${version}/${path}`, `https://${host}`);
}

async function graphRequest(
  url: URL,
  accessToken: string,
  method: 'GET' | 'POST',
  body?: Record<string, string>
): Promise<{ ok: boolean; status: number; payload: GraphResponse }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {})
      },
      ...(body ? { body: new URLSearchParams(body).toString() } : {}),
      cache: 'no-store',
      signal: controller.signal
    });
    const payload = await response.json().catch(() => ({})) as GraphResponse;
    return { ok: response.ok && !payload.error, status: response.status, payload };
  } finally {
    clearTimeout(timer);
  }
}

function blocker(row: Awaited<ReturnType<typeof getDueScheduleBlockers>>[number]): string | null {
  if (!row.scheduled_at) return 'missing_schedule_time';
  if (row.platform !== 'instagram' || row.content_type !== 'reel') return 'publisher_not_connected';
  if (!row.media_url || !row.caption) return 'missing_media_or_caption';
  return null;
}

async function retryOrFail(row: ContentScheduleRow, message: string): Promise<'processing' | 'failed'> {
  const status = row.publish_attempts >= MAX_ATTEMPTS ? 'failed' : 'processing';
  await updateContentSchedule(row.id, {
    status,
    claimed_at: status === 'failed' ? null : new Date(),
    last_error: message.slice(0, 500)
  });
  return status;
}

async function processJob(
  row: ContentScheduleRow,
  options: { accessToken: string; accountId: string; host: string; version: string }
): Promise<JobResult> {
  try {
    let containerId = row.meta_container_id;
    if (!containerId) {
      const created = await graphRequest(
        graphUrl(options.host, options.version, `${encodeURIComponent(options.accountId)}/media`),
        options.accessToken,
        'POST',
        {
          media_type: 'REELS',
          video_url: row.media_url as string,
          caption: row.caption as string,
          share_to_feed: 'true'
        }
      );
      if (!created.ok || !created.payload.id) {
        const nextStatus = await retryOrFail(row, `Meta media container failed (HTTP ${created.status}, code ${created.payload.error?.code ?? 'unknown'}).`);
        return { id: row.id, status: nextStatus, reason: 'container_creation_failed' };
      }
      containerId = created.payload.id;
      await updateContentSchedule(row.id, {
        meta_container_id: containerId,
        status: 'processing',
        claimed_at: new Date(),
        last_error: null
      });
      return { id: row.id, status: 'processing', reason: 'container_created_waiting_for_meta' };
    }

    const statusUrl = graphUrl(options.host, options.version, encodeURIComponent(containerId));
    statusUrl.searchParams.set('fields', 'status_code');
    const status = await graphRequest(statusUrl, options.accessToken, 'GET');
    if (!status.ok || !status.payload.status_code) {
      const nextStatus = await retryOrFail(row, `Meta container status failed (HTTP ${status.status}, code ${status.payload.error?.code ?? 'unknown'}).`);
      return { id: row.id, status: nextStatus, reason: 'container_status_failed' };
    }

    if (status.payload.status_code === 'PUBLISHED') {
      await updateContentSchedule(row.id, {
        status: 'posted',
        published_at: new Date(),
        claimed_at: null,
        last_error: null
      });
      return { id: row.id, status: 'posted', reason: 'already_published' };
    }
    if (status.payload.status_code === 'ERROR' || status.payload.status_code === 'EXPIRED') {
      await updateContentSchedule(row.id, {
        status: 'failed',
        meta_container_id: null,
        claimed_at: null,
        last_error: `Meta container status: ${status.payload.status_code}`
      });
      return { id: row.id, status: 'failed', reason: `container_${status.payload.status_code.toLowerCase()}` };
    }
    if (status.payload.status_code === 'IN_PROGRESS') {
      await updateContentSchedule(row.id, {
        status: 'processing',
        claimed_at: new Date(),
        last_error: null
      });
      return { id: row.id, status: 'processing', reason: 'meta_processing' };
    }
    if (status.payload.status_code !== 'FINISHED') {
      const nextStatus = await retryOrFail(row, 'Meta returned an unknown container state.');
      return { id: row.id, status: nextStatus, reason: 'unknown_container_state' };
    }

    const published = await graphRequest(
      graphUrl(options.host, options.version, `${encodeURIComponent(options.accountId)}/media_publish`),
      options.accessToken,
      'POST',
      { creation_id: containerId }
    );
    if (!published.ok || !published.payload.id) {
      const nextStatus = await retryOrFail(row, `Meta publish failed (HTTP ${published.status}, code ${published.payload.error?.code ?? 'unknown'}).`);
      return { id: row.id, status: nextStatus, reason: 'publish_request_failed' };
    }

    await updateContentSchedule(row.id, {
      status: 'posted',
      published_media_id: published.payload.id,
      published_at: new Date(),
      claimed_at: null,
      last_error: null
    });
    return { id: row.id, status: 'posted' };
  } catch {
    const nextStatus = await retryOrFail(row, 'Meta request timed out or could not be reached.');
    return { id: row.id, status: nextStatus, reason: 'meta_request_unavailable' };
  }
}

export default async function publishCronHandler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', ['GET', 'POST']);
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return res.status(503).json({ error: 'Cron authentication is not configured' });
  if (req.headers.authorization !== `Bearer ${cronSecret}`) return res.status(401).json({ error: 'Unauthorized' });

  const accessToken = process.env.INSTAGRAM_ACCESS_TOKEN;
  const accountId = process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID;
  if (!accessToken || !accountId) {
    return res.status(503).json({ error: 'Instagram publishing credentials are not configured' });
  }
  const host = process.env.INSTAGRAM_GRAPH_API_HOST || 'graph.facebook.com';
  const version = process.env.INSTAGRAM_GRAPH_API_VERSION || 'v27.0';
  if (!['graph.facebook.com', 'graph.instagram.com'].includes(host) || !/^v\d+\.\d+$/.test(version)) {
    return res.status(503).json({ error: 'Instagram Graph API configuration is invalid' });
  }

  try {
    const due = await getDueScheduleBlockers();
    const blockers = due.reduce((counts: Record<string, number>, row) => {
      const reason = blocker(row);
      if (reason) counts[reason] = (counts[reason] || 0) + 1;
      return counts;
    }, {});
    const jobs = await claimDueInstagramReels();
    const results: JobResult[] = [];
    for (const job of jobs) {
      results.push(await processJob(job, { accessToken, accountId, host, version }));
    }
    return res.status(200).json({
      success: true,
      timestamp: new Date().toISOString(),
      executionEnabled: true,
      claimed: jobs.length,
      posted: results.filter(result => result.status === 'posted').length,
      processing: results.filter(result => result.status === 'processing').length,
      failed: results.filter(result => result.status === 'failed').length,
      blockers,
      results: results.map(({ id, status, reason }) => ({ id, status, reason }))
    });
  } catch (error) {
    console.error('Schedule publisher failed:', error instanceof Error ? error.message : 'unknown error');
    return res.status(503).json({ error: 'Schedule publisher is temporarily unavailable' });
  }
}
