/** Durable schedule API backed by the configured PostgreSQL database. */

import { randomUUID } from 'crypto';
import { isIP } from 'net';
import { NextApiRequest, NextApiResponse } from 'next';
import {
  ContentScheduleRow,
  ScheduleContentType,
  SchedulePlatform,
  ScheduleStatus,
  createContentSchedule,
  deleteContentSchedule,
  listContentSchedules,
  ensureContentScheduleSchema,
  updateContentSchedule
} from '../../../lib/content-schedule-store';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
const PLATFORMS = ['youtube', 'instagram', 'tiktok', 'cross'] as const;
const CONTENT_TYPES = ['short', 'main-video', 'reel', 'post', 'community'] as const;
const STATUSES = ['pending', 'scheduled', 'processing', 'posted', 'failed', 'completed'] as const;

type Platform = SchedulePlatform;
type ContentType = ScheduleContentType;

interface ScheduledContent {
  id: string;
  day: string;
  time: string;
  platform: Platform;
  type: ContentType;
  title?: string;
  status: ScheduleStatus;
  agent?: string;
  channel: string;
  viralScore?: number;
  hook?: string;
  scheduledAt?: string;
  mediaUrl?: string;
  caption?: string;
  lastError?: string;
  publishAttempts?: number;
  claimedAt?: string;
  publishedAt?: string;
  publishedMediaId?: string;
  createdAt?: string;
}

function toSchedule(row: ContentScheduleRow, includePrivateFields: boolean): ScheduledContent {
  return {
    id: row.id,
    day: row.day,
    time: row.time,
    platform: row.platform,
    type: row.content_type,
    title: row.title || undefined,
    status: row.status,
    agent: row.agent || undefined,
    channel: row.channel,
    viralScore: row.viral_score == null ? undefined : Number(row.viral_score),
    hook: row.hook || undefined,
    scheduledAt: row.scheduled_at?.toISOString(),
    ...(includePrivateFields ? { mediaUrl: row.media_url || undefined, caption: row.caption || undefined } : {}),
    lastError: row.last_error || undefined,
    publishAttempts: row.publish_attempts ?? 0,
    claimedAt: row.claimed_at?.toISOString(),
    publishedAt: row.published_at?.toISOString(),
    publishedMediaId: row.published_media_id || undefined,
    createdAt: row.created_at.toISOString()
  };
}

function isOneOf<T extends readonly string[]>(values: T, value: unknown): value is T[number] {
  return typeof value === 'string' && values.includes(value);
}

function normalizeTime(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{1,2}:[0-5]\d$/.test(value)) return null;
  const [hourText, minute] = value.split(':');
  const hour = Number(hourText);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return null;
  return `${String(hour).padStart(2, '0')}:${minute}`;
}

function validOptionalText(value: unknown, maxLength: number): value is string | undefined {
  return value === undefined || (typeof value === 'string' && value.trim().length <= maxLength);
}

function normalizeScheduledAt(value: unknown): Date | null | undefined {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !/(Z|[+-]\d{2}:\d{2})$/i.test(value)) return undefined;
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime()) || parsed.getTime() <= Date.now()) return undefined;
  return parsed;
}

function validPublicVideoUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2048) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && Boolean(url.hostname.includes('.')) && isIP(url.hostname) === 0 &&
      !url.username && !url.password &&
      !url.hostname.endsWith('.localhost') && !url.hostname.endsWith('.local') &&
      !url.hostname.endsWith('.internal');
  } catch {
    return false;
  }
}

function utcDayAndTime(date: Date): { day: typeof DAYS[number]; time: string } {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
  return {
    day: days[date.getUTCDay()],
    time: `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`
  };
}

export default async function scheduleHandler(req: NextApiRequest, res: NextApiResponse) {
  if (!['GET', 'POST', 'PUT', 'DELETE'].includes(req.method || '')) {
    res.setHeader('Allow', ['GET', 'POST', 'PUT', 'DELETE']);
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  if (req.method !== 'GET') {
    const apiKey = process.env.AGENT_REACH_API_KEY;
    if (!apiKey) return res.status(503).json({ error: 'Schedule mutations are disabled' });
    if (req.headers.authorization !== `Bearer ${apiKey}`) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
  }

  try {
    await ensureContentScheduleSchema();
    switch (req.method) {
      case 'GET': return await handleGet(req, res, Boolean(process.env.AGENT_REACH_API_KEY && req.headers.authorization === `Bearer ${process.env.AGENT_REACH_API_KEY}`));
      case 'POST': return await handlePost(req, res);
      case 'PUT': return await handlePut(req, res);
      case 'DELETE': return await handleDelete(req, res);
      default: return res.status(405).json({ error: 'Method Not Allowed' });
    }
  } catch (error) {
    console.error('Schedule database request failed:', error instanceof Error ? error.message : 'unknown error');
    return res.status(503).json({ error: 'Schedule storage is temporarily unavailable' });
  }
}

async function handleGet(req: NextApiRequest, res: NextApiResponse, includePrivateFields: boolean) {
  const { id, day, platform, status, type } = req.query;
  if (id !== undefined && typeof id !== 'string') return res.status(400).json({ error: 'Invalid schedule ID' });
  if (day !== undefined && (typeof day !== 'string' || !isOneOf(DAYS, day))) return res.status(400).json({ error: 'Invalid day' });
  if (platform !== undefined && (typeof platform !== 'string' || !isOneOf(PLATFORMS, platform))) return res.status(400).json({ error: 'Invalid platform' });
  if (status !== undefined && (typeof status !== 'string' || !isOneOf(STATUSES, status))) return res.status(400).json({ error: 'Invalid status' });
  if (type !== undefined && (typeof type !== 'string' || !isOneOf(CONTENT_TYPES, type))) return res.status(400).json({ error: 'Invalid content type' });

  const rows = await listContentSchedules({
    id: typeof id === 'string' ? id : undefined,
    day: typeof day === 'string' ? day : undefined,
    platform: typeof platform === 'string' ? platform : undefined,
    status: typeof status === 'string' ? status : undefined,
    type: typeof type === 'string' ? type : undefined
  });

  if (typeof id === 'string') {
    if (!rows[0]) return res.status(404).json({ error: 'Schedule not found' });
    return res.status(200).json({ success: true, data: toSchedule(rows[0], includePrivateFields) });
  }

  const data = rows.map(row => toSchedule(row, includePrivateFields));
  return res.status(200).json({ success: true, data, count: data.length });
}

async function handlePost(req: NextApiRequest, res: NextApiResponse) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const { day, time, platform, type, title, channel, agent, hook, mediaUrl, caption } = body;
  const scheduledAt = normalizeScheduledAt(body.scheduledAt);
  const hasScheduleInput = body.scheduledAt !== undefined && body.scheduledAt !== null && body.scheduledAt !== '';
  const derived = scheduledAt ? utcDayAndTime(scheduledAt) : null;
  const normalizedDay = derived?.day ?? day;
  const normalizedTime = derived?.time ?? normalizeTime(time);

  if (scheduledAt === undefined || !isOneOf(DAYS, normalizedDay) || !normalizedTime || !isOneOf(PLATFORMS, platform) || !isOneOf(CONTENT_TYPES, type)) {
    return res.status(400).json({
      error: 'Invalid schedule fields',
      required: ['scheduledAt (UTC ISO timestamp) or day + time', 'platform', 'type']
    });
  }
  if (!validOptionalText(title, 200) || !validOptionalText(channel, 120) || !validOptionalText(agent, 120) || !validOptionalText(hook, 500) ||
      !validOptionalText(mediaUrl, 2048) || !validOptionalText(caption, 2200)) {
    return res.status(400).json({ error: 'Schedule text fields exceed the allowed length' });
  }
  if (hasScheduleInput && (!validPublicVideoUrl(mediaUrl) || typeof caption !== 'string' || !caption.trim())) {
    return res.status(400).json({ error: 'Scheduled publishing requires a public HTTPS video URL and a non-empty caption.' });
  }

  let media: string | null = null;
  if (mediaUrl !== undefined) {
    if (!validPublicVideoUrl(mediaUrl)) return res.status(400).json({ error: 'mediaUrl must be a public HTTPS video URL.' });
    media = mediaUrl;
  }
  if (caption !== undefined && typeof caption !== 'string') return res.status(400).json({ error: 'caption must be text.' });

  const result = await createContentSchedule({
    id: `schedule_${randomUUID()}`,
    day: normalizedDay,
    time: normalizedTime,
    platform,
    type,
    title: typeof title === 'string' && title.trim() ? title.trim() : `${normalizedDay} ${normalizedTime}`,
    status: scheduledAt ? 'scheduled' : 'pending',
    agent: typeof agent === 'string' ? agent.trim() || null : null,
    channel: typeof channel === 'string' ? channel.trim() || 'default' : 'default',
    hook: typeof hook === 'string' ? hook.trim() || null : null,
    scheduledAt: scheduledAt ?? null,
    mediaUrl: media,
    caption: typeof caption === 'string' ? caption.trim() : null
  });

  return res.status(201).json({ success: true, data: toSchedule(result, true) });
}

async function handlePut(req: NextApiRequest, res: NextApiResponse) {
  const { id } = req.query;
  if (typeof id !== 'string' || !id) return res.status(400).json({ error: 'Schedule ID required' });

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const updates: Partial<ContentScheduleRow> = {};

  const rawAction = typeof req.query.action === 'string' ? req.query.action : body.action;
  const action = typeof rawAction === 'string' ? rawAction.trim().toLowerCase() : '';

  if (action === 'retry' || action === 'publish_now') {
    const existing = (await listContentSchedules({ id }))[0];
    if (!existing) return res.status(404).json({ error: 'Schedule not found' });

    if (action === 'retry') {
      const claimedAtMs = existing.claimed_at ? new Date(existing.claimed_at).getTime() : null;
      const staleProcessing = existing.status === 'processing' &&
        claimedAtMs !== null && Number.isFinite(claimedAtMs) &&
        Date.now() - claimedAtMs > 15 * 60 * 1000;
      if (existing.status !== 'failed' && !staleProcessing) {
        return res.status(409).json({
          error: existing.status === 'processing'
            ? 'This schedule is still being processed. Retry is allowed after 15 minutes of no activity.'
            : 'Only failed or stale processing schedules can be retried.'
        });
      }
      const retryUpdate: Partial<ContentScheduleRow> = {
        status: 'scheduled',
        claimed_at: null,
        last_error: null,
        publish_attempts: 0
      };
      // A container that Meta rejected or expired must be recreated on retry.
      // A container that is merely being polled is kept so polling resumes.
      if (/Meta container status:\s*(ERROR|EXPIRED)/i.test(existing.last_error || '')) {
        retryUpdate.meta_container_id = null;
      }
      const result = await updateContentSchedule(id, retryUpdate, ['failed', 'processing']);
      if (!result) {
        return res.status(409).json({ error: 'This schedule changed state before the retry was applied. Refresh and try again.' });
      }
      return res.status(200).json({ success: true, data: toSchedule(result, true) });
    }

    // action === 'publish_now'
    if (!['pending', 'scheduled', 'failed'].includes(existing.status)) {
      return res.status(409).json({ error: 'Only pending, scheduled, or failed schedules can be published now.' });
    }
    if (!existing.media_url || !existing.caption) {
      return res.status(400).json({ error: 'Publishing now requires a public mediaUrl and a caption.' });
    }
    const now = new Date();
    const derived = utcDayAndTime(now);
    const publishUpdate: Partial<ContentScheduleRow> = {
      status: 'scheduled',
      scheduled_at: now,
      day: derived.day,
      time: derived.time,
      claimed_at: null,
      last_error: null,
      publish_attempts: 0,
      meta_container_id: null
    };
    const result = await updateContentSchedule(id, publishUpdate, ['pending', 'scheduled', 'failed']);
    if (!result) {
      return res.status(409).json({ error: 'This schedule changed state before it could be rescheduled. Refresh and try again.' });
    }
    return res.status(200).json({ success: true, data: toSchedule(result, true) });
  }

  if (body.status !== undefined) {
    if (!['pending', 'scheduled', 'failed'].includes(body.status)) {
      return res.status(400).json({ error: 'status can only be set to pending, scheduled, or failed by an operator.' });
    }
    updates.status = body.status;
  }
  if (body.title !== undefined) {
    if (!validOptionalText(body.title, 200) || typeof body.title !== 'string') return res.status(400).json({ error: 'Invalid title' });
    updates.title = body.title.trim() || null;
  }
  if (body.time !== undefined) {
    const normalizedTime = normalizeTime(body.time);
    if (!normalizedTime) return res.status(400).json({ error: 'Invalid time; expected HH:mm' });
    updates.time = normalizedTime;
  }
  if (body.type !== undefined) {
    if (!isOneOf(CONTENT_TYPES, body.type)) return res.status(400).json({ error: 'Invalid content type' });
    updates.content_type = body.type;
  }
  if (body.scheduledAt !== undefined) {
    const scheduledAt = normalizeScheduledAt(body.scheduledAt);
    if (!scheduledAt) return res.status(400).json({ error: 'scheduledAt must be a future ISO timestamp.' });
    updates.scheduled_at = scheduledAt;
    const derived = utcDayAndTime(scheduledAt);
    updates.day = derived.day;
    updates.time = derived.time;
  }
  if (body.mediaUrl !== undefined) {
    if (!validPublicVideoUrl(body.mediaUrl)) return res.status(400).json({ error: 'mediaUrl must be a public HTTPS video URL.' });
    updates.media_url = body.mediaUrl;
  }
  if (body.caption !== undefined) {
    if (typeof body.caption !== 'string' || body.caption.length > 2200 || !body.caption.trim()) return res.status(400).json({ error: 'caption must be non-empty text up to 2200 characters.' });
    updates.caption = body.caption.trim();
  }
  const existingRows = await listContentSchedules({ id });
  const existing = existingRows[0];
  if (!existing) return res.status(404).json({ error: 'Schedule not found' });
  if (['processing', 'posted', 'completed'].includes(existing.status)) {
    return res.status(409).json({ error: 'This schedule is already being processed or published and cannot be edited.' });
  }
  const nextScheduledAt = updates.scheduled_at ?? existing.scheduled_at;
  const nextMediaUrl = updates.media_url ?? existing.media_url;
  const nextCaption = updates.caption ?? existing.caption;
  if (updates.status === 'scheduled' && (!nextScheduledAt || !nextMediaUrl || !nextCaption)) {
    return res.status(400).json({ error: 'To mark a post scheduled, provide a future scheduledAt, public mediaUrl, and caption.' });
  }
  if (Object.keys(updates).length === 0) return res.status(400).json({ error: 'No valid fields to update' });

  if (existing.status === 'failed') {
    const mediaChanged = (updates.media_url !== undefined && updates.media_url !== existing.media_url) ||
      (updates.caption !== undefined && updates.caption !== existing.caption);
    if (mediaChanged) updates.meta_container_id = null;
    if (updates.status === 'scheduled' || mediaChanged) {
      updates.publish_attempts = 0;
      updates.claimed_at = null;
      updates.last_error = null;
    }
  }
  const result = await updateContentSchedule(id, updates, ['pending', 'scheduled', 'failed']);
  if (!result) return res.status(409).json({ error: 'This schedule started processing; refresh before editing.' });
  return res.status(200).json({ success: true, data: toSchedule(result, true) });
}

async function handleDelete(req: NextApiRequest, res: NextApiResponse) {
  const { id } = req.query;
  if (typeof id !== 'string' || !id) return res.status(400).json({ error: 'Schedule ID required' });

  const current = (await listContentSchedules({ id }))[0];
  if (!current) return res.status(404).json({ error: 'Schedule not found' });
  if (['processing', 'posted', 'completed'].includes(current.status)) {
    return res.status(409).json({ error: 'A processing or published schedule cannot be deleted.' });
  }
  const result = await deleteContentSchedule(id);
  if (!result) return res.status(409).json({ error: 'Schedule could not be deleted because it changed state.' });
  return res.status(200).json({ success: true, message: `Schedule ${id} removed`, data: toSchedule(result, true) });
}
