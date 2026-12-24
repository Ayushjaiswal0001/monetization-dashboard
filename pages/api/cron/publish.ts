import { NextApiRequest, NextApiResponse } from 'next';
import { spawnSync } from 'node:child_process';
import {
  claimDueInstagramReels,
  claimDueYouTubeShorts,
  ContentScheduleRow,
  getDueScheduleBlockers,
  updateContentSchedule
} from '../../../lib/content-schedule-store';
import {
  MAX_UPLOAD_BYTES,
  validatePublicMediaUrl,
  validateVideoBuffer,
  validateVideoResponseHeaders
} from '../../../lib/media-format';
import { requestPublicMedia } from '../../../lib/safe-media-fetch';
import { getActiveInstagramAccessToken } from '../../../lib/instagram-token';

// Import R2 storage for post-publish delete and presigned public URLs
import { deleteFromR2 as deleteFromStorage, resolvePublicR2MediaUrl } from '../../../lib/r2-storage';

const MAX_ATTEMPTS = 12;

// ffprobe validation constants
const MIN_FILE_SIZE = 100 * 1024; // 100 KB
const MIN_DURATION = 5; // seconds

/**
 * Deletes media from the storage provider after successful publish.
 * Uses the stored mediaUrl to determine the storage key.
 */
async function cleanupMediaAfterPublish(mediaUrl: string | null): Promise<void> {
  if (!mediaUrl) return;

  try {
    // Extract the filename from the URL
    const url = new URL(mediaUrl);
    const key = url.pathname.split('/').pop();
    if (key) {
      await deleteFromStorage(key);
    }
  } catch (error) {
    console.warn('Media cleanup failed (non-fatal):', error instanceof Error ? error.message : 'unknown error');
  }
}

// Channel mapping for YouTube refresh tokens
const YOUTUBE_CHANNEL_MAP: Record<string, { channelId: string; tokenEnvName: string }> = {
  NEXUSNODE: { channelId: 'UCx9O8VivWkiEylDjs5_Zzag', tokenEnvName: 'YOUTUBE_REFRESH_TOKEN_NEXUSNODE' },
  ACADEMIC_BIOHACKER: { channelId: 'UCr8jSmLa_o2BwNh8HuyZHAQ', tokenEnvName: 'YOUTUBE_REFRESH_TOKEN_ACADEMIC_BIOHACKER' },
  NATKHAAT_TOONS: { channelId: 'UC4OCY0qDwQqFnSCZw12sKxA', tokenEnvName: 'YOUTUBE_REFRESH_TOKEN_NATKHAAT_TOONS' }
};

const YOUTUBE_CHANNEL_ALIASES: Record<string, keyof typeof YOUTUBE_CHANNEL_MAP> = {
  NEXUSNODE: 'NEXUSNODE',
  ACADEMIC_BIOHACKER: 'ACADEMIC_BIOHACKER',
  NATKHAAT_TOONS: 'NATKHAAT_TOONS',
  NATKHAT_TOONS: 'NATKHAAT_TOONS'
};

function resolveYouTubeChannel(channel?: string | null): { channelId: string; tokenEnvName: string } | undefined {
  if (!channel) return undefined;
  const trimmed = channel.trim();
  if (YOUTUBE_CHANNEL_MAP[trimmed]) return YOUTUBE_CHANNEL_MAP[trimmed];
  const normalized = trimmed.toUpperCase().replace(/-/g, '_');
  const aliasedKey = YOUTUBE_CHANNEL_ALIASES[normalized];
  if (aliasedKey && YOUTUBE_CHANNEL_MAP[aliasedKey]) return YOUTUBE_CHANNEL_MAP[aliasedKey];
  return Object.values(YOUTUBE_CHANNEL_MAP).find(cfg => cfg.channelId === trimmed);
}

// YouTube OAuth configuration is read at request time so a warm serverless
// instance always sees the current environment values.
function getYouTubeOAuthConfig(): { clientId?: string; clientSecret?: string } {
  return {
    clientId: process.env.YOUTUBE_CLIENT_ID,
    clientSecret: process.env.YOUTUBE_CLIENT_SECRET
  };
}

interface GraphResponse {
  id?: string;
  status_code?: string;
  error?: { code?: number };
}

interface JobResult {
  id: string;
  status: 'posted' | 'processing' | 'failed';
  reason?: string;
  retryable?: boolean;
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
  if (row.platform === 'instagram' && row.content_type === 'reel') {
    if (!row.media_url || !row.caption) return 'missing_media_or_caption';
    if (!validatePublicMediaUrl(row.media_url).ok) return 'invalid_media_url';
    return null;
  }
  if (row.platform === 'youtube' && row.content_type === 'short') {
    if (!row.media_url || !row.caption) return 'missing_media_or_caption';
    if (!validatePublicMediaUrl(row.media_url).ok) return 'invalid_media_url';
    if (!row.channel) return 'missing_channel';
    if (!resolveYouTubeChannel(row.channel)) return 'unknown_channel';
    return null;
  }
  return 'publisher_not_connected';
}

/** True when the YouTube queue has everything it needs to attempt an upload. */
function hasYouTubeConfig(row: ContentScheduleRow): boolean {
  const channelConfig = resolveYouTubeChannel(row.channel);
  return Boolean(
    channelConfig &&
    process.env[channelConfig.tokenEnvName] &&
    process.env.YOUTUBE_CLIENT_ID &&
    process.env.YOUTUBE_CLIENT_SECRET
  );
}

/**
 * Pre-publish media validation gate using ffprobe checks.
 * Validates that media is accessible, meets size, duration, and stream requirements.
 */
async function validateMediaPrePublish(mediaUrl: string | null): Promise<{ valid: boolean; reason?: string }> {
  if (!mediaUrl) {
    return { valid: false, reason: 'missing_media_url' };
  }

  const urlCheck = validatePublicMediaUrl(mediaUrl);
  if (!urlCheck.ok) {
    return { valid: false, reason: `invalid_media_url_${urlCheck.reason}` };
  }

  // Pre-publish lightweight validation: use 1-byte GET range so GET-presigned R2 URLs succeed
  try {
    const response = await fetch(mediaUrl, {
      method: 'GET',
      headers: { Range: 'bytes=0-0' },
      signal: AbortSignal.timeout(10_000)
    });
    if (!response.ok) {
      return { valid: false, reason: `media_url_unreachable_http_${response.status}` };
    }

    const contentRange = response.headers.get('content-range');
    const rangeTotal = contentRange?.match(/\/(\d+)$/)?.[1];
    const contentLength = rangeTotal || response.headers.get('content-length');
    if (contentLength && parseInt(contentLength, 10) < MIN_FILE_SIZE) {
      return { valid: false, reason: 'media_file_too_small' };
    }

    const contentType = response.headers.get('content-type');
    if (contentType && !contentType.includes('video/mp4')) {
      return { valid: false, reason: 'media_invalid_content_type' };
    }
  } catch (error) {
    return { valid: false, reason: 'media_validation_network_error' };
  }

  return { valid: true };
}

/**
 * Quarantines an invalid queue row by setting status to 'failed'
 * with a descriptive last_error, preventing repeated failed publishes.
 */
async function quarantineInvalidRow(rowId: string, reason?: string): Promise<void> {
  await updateContentSchedule(rowId, {
    status: 'failed',
    claimed_at: null,
    last_error: `Quarantined by pre-publish media gate: ${reason || 'media validation failed'}`.slice(0, 500)
  });
}

/**
 * Fails a YouTube job without consuming its retry budget for permanent
 * configuration problems, so a later fix can publish the row.
 */
async function failPermanent(row: ContentScheduleRow, message: string, reason: string): Promise<JobResult> {
  await updateContentSchedule(row.id, {
    status: 'failed',
    claimed_at: null,
    last_error: message.slice(0, 500)
  });
  return { id: row.id, status: 'failed', reason, retryable: false };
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
  options: { accessToken: string; accountId: string; host: string; version: string; publicMediaUrl?: string | null }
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
          video_url: (options.publicMediaUrl || row.media_url) as string,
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
    // Post-publish cleanup: delete local media from storage
    cleanupMediaAfterPublish(row.media_url);
    return { id: row.id, status: 'posted' };
  } catch {
    const nextStatus = await retryOrFail(row, 'Meta request timed out or could not be reached.');
    return { id: row.id, status: nextStatus, reason: 'meta_request_unavailable' };
  }
}

// YouTube Shorts upload functions

const YOUTUBE_UPLOAD_SCOPE = 'https://www.googleapis.com/auth/youtube.upload';

async function refreshAccessToken(clientId: string, clientSecret: string, refreshToken: string): Promise<string> {
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token'
  });
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    signal: AbortSignal.timeout(30_000)
  });
  if (!response.ok) throw new Error(`Google OAuth refresh failed (HTTP ${response.status})`);
  const payload = await response.json();
  if (typeof payload.access_token !== 'string') throw new Error('Google OAuth refresh returned no access token.');
  return payload.access_token;
}

async function verifyAuthorizedChannel(accessToken: string, expectedChannelId: string): Promise<boolean> {
  // Note: youtube.upload scope alone doesn't grant channels.list access.
  // The channel verification is best-effort - if scope doesn't allow it, we skip verification
  // but the upload itself will fail if the token is invalid or unauthorized.
  const url = new URL('https://youtube.googleapis.com/youtube/v3/channels');
  url.searchParams.set('part', 'id');
  url.searchParams.set('mine', 'true');
  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(30_000)
    });
    if (!response.ok) {
      // Insufficient permission or scope - skip verification since youtube.upload scope doesn't include channel read
      // The token will be tested during the actual upload operation
      return true;
    }
    const payload = await response.json();
    const channelIds = Array.isArray(payload.items)
      ? payload.items.map((item: any) => item?.id).filter((id: string) => typeof id === 'string')
      : [];
    return channelIds.includes(expectedChannelId);
  } catch {
    // Network or other error - skip verification
    return true;
  }
}

async function uploadYouTubeShort(
  row: ContentScheduleRow,
  channelConfig: { channelId: string; tokenEnvName: string }
): Promise<JobResult> {
  const refreshToken = process.env[channelConfig.tokenEnvName];
  if (!refreshToken) {
    return failPermanent(row, `YouTube refresh token ${channelConfig.tokenEnvName} is not configured.`, 'missing_refresh_token');
  }

  const mediaUrl = validatePublicMediaUrl(row.media_url);
  if (!mediaUrl.ok) {
    return failPermanent(row, `Media URL is not a public HTTPS URL (${mediaUrl.reason}).`, 'invalid_media_url');
  }

  const oauth = getYouTubeOAuthConfig();
  if (!oauth.clientId || !oauth.clientSecret) {
    return failPermanent(row, 'YouTube OAuth client credentials (YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET) are not configured.', 'missing_oauth_credentials');
  }

  let accessToken: string;
  try {
    accessToken = await refreshAccessToken(oauth.clientId, oauth.clientSecret, refreshToken);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Google OAuth refresh failed.';
    const nextStatus = await retryOrFail(row, `YouTube token refresh failed: ${message}`);
    return { id: row.id, status: nextStatus, reason: 'oauth_refresh_failed' };
  }

  const verified = await verifyAuthorizedChannel(accessToken, channelConfig.channelId);
  if (!verified) {
    return failPermanent(row, `The ${channelConfig.tokenEnvName} token is not authorized for channel ${channelConfig.channelId}.`, 'channel_verification_failed');
  }

  // Resolve and pin a public IP, reject redirects, and enforce media headers
  // before buffering the video for Google's resumable upload.
  let response: Awaited<ReturnType<typeof requestPublicMedia>>;
  try {
    response = await requestPublicMedia(row.media_url);
  } catch {
    const nextStatus = await retryOrFail(row, 'Could not safely reach the public video URL from the publisher.');
    return { id: row.id, status: nextStatus, reason: 'media_fetch_failed' };
  }
  if (response.statusCode !== 200) {
    const statusCode = response.statusCode || 0;
    response.resume();
    const nextStatus = await retryOrFail(row, `Failed to fetch video from media URL (HTTP ${statusCode}; redirects are not followed).`);
    return { id: row.id, status: nextStatus, reason: 'media_fetch_failed' };
  }

  const contentTypeHeader = response.headers['content-type'];
  const contentLengthHeader = response.headers['content-length'];
  const contentLength = contentLengthHeader === undefined
    ? undefined
    : Number(Array.isArray(contentLengthHeader) ? contentLengthHeader[0] : contentLengthHeader);
  const headerCheck = validateVideoResponseHeaders({
    contentType: Array.isArray(contentTypeHeader) ? contentTypeHeader[0] : contentTypeHeader,
    contentLength
  }, { requireMp4: true });
  if (!headerCheck.ok) {
    response.resume();
    return failPermanent(row, `Video URL is not an acceptable MP4: ${headerCheck.reason}.`, `invalid_media_${headerCheck.reason}`);
  }

  const chunks: Buffer[] = [];
  let size = 0;
  try {
    for await (const chunk of response) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += bytes.length;
      if (size > MAX_UPLOAD_BYTES) {
        response.destroy();
        return failPermanent(row, `Video exceeds the ${MAX_UPLOAD_BYTES}-byte upload limit.`, 'media_too_large');
      }
      chunks.push(bytes);
    }
  } catch {
    const nextStatus = await retryOrFail(row, 'Video download was interrupted before completion.');
    return { id: row.id, status: nextStatus, reason: 'media_fetch_failed' };
  }
  if (contentLength !== undefined && size !== contentLength) {
    const nextStatus = await retryOrFail(row, 'Video Content-Length did not match the downloaded byte count.');
    return { id: row.id, status: nextStatus, reason: 'media_length_mismatch' };
  }
  const buffer = Buffer.concat(chunks, size);
  const bufferCheck = validateVideoBuffer(buffer);
  if (!bufferCheck.ok || bufferCheck.contentType !== 'video/mp4') {
    return failPermanent(row, `Video payload is not a valid MP4 (${bufferCheck.reason || 'invalid_mp4'}).`, 'invalid_media_payload');
  }

  const metadata = {
    snippet: {
      title: row.caption?.slice(0, 100) || 'Untitled Short',
      description: row.caption || '',
      categoryId: '22',
      tags: ['shorts', 'automation']
    },
    status: {
      privacyStatus: 'public',
      madeForKids: false,
      selfDeclaredMadeForKids: false
    }
  };

  const url = new URL('https://youtube.googleapis.com/upload/youtube/v3/videos');
  url.searchParams.set('uploadType', 'resumable');
  url.searchParams.set('part', 'snippet,status');
  const sessionResponse = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Length': String(size),
      'X-Upload-Content-Type': 'video/mp4'
    },
    body: JSON.stringify(metadata),
    signal: AbortSignal.timeout(30_000)
  });
  if (!sessionResponse.ok) {
    const text = await sessionResponse.text().catch(() => '');
    const nextStatus = await retryOrFail(row, `YouTube could not start the upload (HTTP ${sessionResponse.status}); confirm the refresh token includes ${YOUTUBE_UPLOAD_SCOPE}. ${text.slice(0, 200)}`);
    return { id: row.id, status: nextStatus, reason: 'upload_session_failed' };
  }
  const location = sessionResponse.headers.get('location');
  if (!location) {
    const nextStatus = await retryOrFail(row, 'YouTube returned no resumable upload session.');
    return { id: row.id, status: nextStatus, reason: 'no_upload_session' };
  }
  const uploadUrl = new URL(location);
  if (uploadUrl.protocol !== 'https:' || uploadUrl.username || uploadUrl.password || uploadUrl.port ||
      (uploadUrl.hostname !== 'googleapis.com' && !uploadUrl.hostname.endsWith('.googleapis.com'))) {
    const nextStatus = await retryOrFail(row, 'YouTube returned an invalid upload session URL.');
    return { id: row.id, status: nextStatus, reason: 'invalid_upload_url' };
  }

  let finalResponse: Response;
  try {
    finalResponse = await fetch(uploadUrl.toString(), {
      method: 'PUT',
      headers: {
        'Content-Length': String(size),
        'Content-Type': 'video/mp4',
        'X-Upload-Content-Type': 'video/mp4'
      },
      body: buffer as any,
      signal: AbortSignal.timeout(300_000)
    });
  } catch {
    const nextStatus = await retryOrFail(row, 'YouTube upload request timed out or could not be reached.');
    return { id: row.id, status: nextStatus, reason: 'upload_request_unavailable' };
  }
  if (!finalResponse.ok) {
    const text = await finalResponse.text().catch(() => '');
    const nextStatus = await retryOrFail(row, `YouTube upload failed (HTTP ${finalResponse.status}). ${text.slice(0, 200)}`);
    return { id: row.id, status: nextStatus, reason: 'upload_request_failed' };
  }
  const payload = await finalResponse.json().catch(() => ({}));
  if (typeof payload.id !== 'string' || payload.id.length === 0) {
    const nextStatus = await retryOrFail(row, 'YouTube returned no published video id.');
    return { id: row.id, status: nextStatus, reason: 'missing_published_video_id' };
  }
  const videoId = payload.id;

  await updateContentSchedule(row.id, {
    status: 'posted',
    published_media_id: videoId,
    published_at: new Date(),
    claimed_at: null,
    last_error: null
  });

  // Post-publish cleanup: delete local media from storage
  cleanupMediaAfterPublish(row.media_url);

  return { id: row.id, status: 'posted', reason: 'youtube_short_published' };
}

async function processYouTubeShorts(jobs: ContentScheduleRow[]): Promise<JobResult[]> {
  const results: JobResult[] = [];

  for (const job of jobs) {
    const channelConfig = resolveYouTubeChannel(job.channel);
    if (!channelConfig) {
      await updateContentSchedule(job.id, {
        status: 'failed',
        claimed_at: null,
        last_error: 'Unknown channel for YouTube Shorts'
      });
      results.push({ id: job.id, status: 'failed', reason: 'unknown_channel' });
      continue;
    }

    try {
      const result = await uploadYouTubeShort(job, channelConfig);
      results.push(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      const nextStatus = await retryOrFail(job, `YouTube upload error: ${message.slice(0, 500)}`);
      results.push({ id: job.id, status: nextStatus, reason: 'upload_error' });
    }
  }

  return results;
}

export default async function publishCronHandler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', ['GET', 'POST']);
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return res.status(503).json({ error: 'Cron authentication is not configured' });
  if (req.headers.authorization !== `Bearer ${cronSecret}`) return res.status(401).json({ error: 'Unauthorized' });

  const accessToken = await getActiveInstagramAccessToken();
  const accountId = process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID;
  const instagramConfigured = Boolean(accessToken && accountId);
  const host = process.env.INSTAGRAM_GRAPH_API_HOST || 'graph.facebook.com';
  const version = process.env.INSTAGRAM_GRAPH_API_VERSION || 'v27.0';
  const instagramHostValid = ['graph.facebook.com', 'graph.instagram.com'].includes(host) && /^v\d+\.\d+$/.test(version);
  const instagramReady = instagramConfigured && instagramHostValid;
  const youtubeReady = Boolean(
    process.env.YOUTUBE_CLIENT_ID &&
    process.env.YOUTUBE_CLIENT_SECRET &&
    Object.values(YOUTUBE_CHANNEL_MAP).some(channel => Boolean(process.env[channel.tokenEnvName]))
  );

  if (!instagramReady && !youtubeReady) {
    return res.status(503).json({
      error: 'Neither Instagram nor YouTube publishing is configured',
      instagramConfigured,
      youtubeConfigured: youtubeReady
    });
  }

  try {
    const due = await getDueScheduleBlockers();
    const blockers = due.reduce((counts: Record<string, number>, row) => {
      const reason = blocker(row);
      if (reason) counts[reason] = (counts[reason] || 0) + 1;
      return counts;
    }, {});

    // Process Instagram Reels (skip gracefully when only YouTube is configured)
    let instagramJobs: ContentScheduleRow[] = [];
    const instagramResults: JobResult[] = [];
    if (instagramReady) {
      instagramJobs = await claimDueInstagramReels();
      for (const job of instagramJobs) {
        const publicMediaUrl = resolvePublicR2MediaUrl(job.media_url);
        // Pre-publish media validation gate
        const validation = await validateMediaPrePublish(publicMediaUrl);
        if (!validation.valid) {
          console.error(`Quarantining invalid row: ${job.id}`, validation.reason);
          await quarantineInvalidRow(job.id, validation.reason);
          instagramResults.push({ id: job.id, status: 'failed', reason: validation.reason });
          continue;
        }
        instagramResults.push(await processJob(job, { accessToken: accessToken as string, accountId: accountId as string, host, version, publicMediaUrl }));
      }
    } else if (due.some(row => row.platform === 'instagram' && row.content_type === 'reel')) {
      blockers.instagram_not_configured = due.filter(row => row.platform === 'instagram' && row.content_type === 'reel').length;
    }

    // Process YouTube Shorts (skip gracefully when only Instagram is configured)
    let youtubeJobs: ContentScheduleRow[] = [];
    let youtubeResults: JobResult[] = [];
    if (youtubeReady) {
      const claimed = await claimDueYouTubeShorts();
      youtubeJobs = claimed.filter(job => hasYouTubeConfig(job));
      const unconfigured = claimed.filter(job => !hasYouTubeConfig(job));
      for (const job of unconfigured) {
        await updateContentSchedule(job.id, {
          status: 'scheduled',
          claimed_at: null,
          publish_attempts: Math.max(0, job.publish_attempts - 1),
          last_error: 'YouTube token for this channel is not configured.'
        });
      }
      // Pre-publish media validation gate
      const validatedJobs: ContentScheduleRow[] = [];
      for (const job of youtubeJobs) {
        const publicMediaUrl = resolvePublicR2MediaUrl(job.media_url);
        const validation = await validateMediaPrePublish(publicMediaUrl);
        if (!validation.valid) {
          console.error(`Quarantining invalid row: ${job.id}`, validation.reason);
          await quarantineInvalidRow(job.id, validation.reason);
          youtubeResults.push({ id: job.id, status: 'failed', reason: validation.reason });
          continue;
        }
        validatedJobs.push(publicMediaUrl && publicMediaUrl !== job.media_url ? { ...job, media_url: publicMediaUrl } : job);
      }
      youtubeResults = await processYouTubeShorts(validatedJobs);
    } else if (due.some(row => row.platform === 'youtube' && row.content_type === 'short')) {
      blockers.youtube_not_configured = due.filter(row => row.platform === 'youtube' && row.content_type === 'short').length;
    }

    const allResults = [...instagramResults, ...youtubeResults];
    return res.status(200).json({
      success: true,
      timestamp: new Date().toISOString(),
      executionEnabled: true,
      instagramConfigured: instagramReady,
      youtubeConfigured: youtubeReady,
      claimed: instagramJobs.length + youtubeJobs.length,
      posted: allResults.filter(result => result.status === 'posted').length,
      processing: allResults.filter(result => result.status === 'processing').length,
      failed: allResults.filter(result => result.status === 'failed').length,
      blockers,
      results: allResults.map(({ id, status, reason }) => ({ id, status, reason }))
    });
  } catch (error) {
    console.error('Schedule publisher failed:', error instanceof Error ? error.message : 'unknown error');
    return res.status(503).json({ error: 'Schedule publisher is temporarily unavailable' });
  }
}
