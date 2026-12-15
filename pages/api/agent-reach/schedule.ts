/** Durable schedule API backed by the configured PostgreSQL database. */

import { randomUUID } from 'crypto';
import { NextApiRequest, NextApiResponse } from 'next';
import { getPostgresPool } from '../../../lib/postgres';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
const PLATFORMS = ['youtube', 'instagram', 'tiktok', 'cross'] as const;
const CONTENT_TYPES = ['short', 'main-video', 'reel', 'post', 'community'] as const;
const STATUSES = ['pending', 'scheduled', 'posted', 'failed', 'completed'] as const;

type Platform = typeof PLATFORMS[number];
type ContentType = typeof CONTENT_TYPES[number];
type ScheduleStatus = typeof STATUSES[number];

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
  createdAt?: string;
}

interface ScheduleRow {
  id: string;
  day: string;
  time: string;
  platform: Platform;
  content_type: ContentType;
  title: string | null;
  status: ScheduleStatus;
  agent: string | null;
  channel: string;
  viral_score: number | null;
  hook: string | null;
  created_at: Date;
}

let scheduleSchema: Promise<void> | undefined;

async function ensureScheduleSchema(): Promise<void> {
  if (!scheduleSchema) {
    scheduleSchema = getPostgresPool().query(`
      CREATE TABLE IF NOT EXISTS content_schedules (
        id TEXT PRIMARY KEY,
        day TEXT NOT NULL CHECK (day IN ('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday')),
        time TEXT NOT NULL,
        platform TEXT NOT NULL CHECK (platform IN ('youtube', 'instagram', 'tiktok', 'cross')),
        content_type TEXT NOT NULL CHECK (content_type IN ('short', 'main-video', 'reel', 'post', 'community')),
        title TEXT,
        status TEXT NOT NULL CHECK (status IN ('pending', 'scheduled', 'posted', 'failed', 'completed')),
        agent TEXT,
        channel TEXT NOT NULL,
        viral_score DOUBLE PRECISION,
        hook TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `).then(() => getPostgresPool().query(`
      CREATE INDEX IF NOT EXISTS content_schedules_filter_idx
        ON content_schedules (day, platform, status, content_type)
    `)).then(() => undefined).catch(error => {
      scheduleSchema = undefined;
      throw error;
    });
  }
  await scheduleSchema;
}

function toSchedule(row: ScheduleRow): ScheduledContent {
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
    await ensureScheduleSchema();
    switch (req.method) {
      case 'GET': return await handleGet(req, res);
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

async function handleGet(req: NextApiRequest, res: NextApiResponse) {
  const { id, day, platform, status, type } = req.query;
  if (id !== undefined && typeof id !== 'string') return res.status(400).json({ error: 'Invalid schedule ID' });
  if (day !== undefined && (typeof day !== 'string' || !isOneOf(DAYS, day))) return res.status(400).json({ error: 'Invalid day' });
  if (platform !== undefined && (typeof platform !== 'string' || !isOneOf(PLATFORMS, platform))) return res.status(400).json({ error: 'Invalid platform' });
  if (status !== undefined && (typeof status !== 'string' || !isOneOf(STATUSES, status))) return res.status(400).json({ error: 'Invalid status' });
  if (type !== undefined && (typeof type !== 'string' || !isOneOf(CONTENT_TYPES, type))) return res.status(400).json({ error: 'Invalid content type' });

  const conditions: string[] = [];
  const values: string[] = [];
  for (const [column, value] of [
    ['id', id],
    ['day', day],
    ['platform', platform],
    ['status', status],
    ['content_type', type]
  ] as const) {
    if (typeof value === 'string') {
      values.push(value);
      conditions.push(`${column} = $${values.length}`);
    }
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const result = await getPostgresPool().query<ScheduleRow>(
    `SELECT id, day, time, platform, content_type, title, status, agent, channel, viral_score, hook, created_at
     FROM content_schedules ${where} ORDER BY created_at DESC`,
    values
  );

  if (typeof id === 'string') {
    if (!result.rows[0]) return res.status(404).json({ error: 'Schedule not found' });
    return res.status(200).json({ success: true, data: toSchedule(result.rows[0]) });
  }

  const data = result.rows.map(toSchedule);
  return res.status(200).json({ success: true, data, count: data.length });
}

async function handlePost(req: NextApiRequest, res: NextApiResponse) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const { day, time, platform, type, title, channel, agent, hook } = body;
  const normalizedTime = normalizeTime(time);

  if (!isOneOf(DAYS, day) || !normalizedTime || !isOneOf(PLATFORMS, platform) || !isOneOf(CONTENT_TYPES, type)) {
    return res.status(400).json({
      error: 'Invalid schedule fields',
      required: ['day', 'time (HH:mm)', 'platform', 'type']
    });
  }
  if (!validOptionalText(title, 200) || !validOptionalText(channel, 120) || !validOptionalText(agent, 120) || !validOptionalText(hook, 500)) {
    return res.status(400).json({ error: 'Schedule text fields exceed the allowed length' });
  }

  const createdAt = new Date();
  const result = await getPostgresPool().query<ScheduleRow>(
    `INSERT INTO content_schedules (id, day, time, platform, content_type, title, status, agent, channel, hook, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, 'pending', $7, $8, $9, $10)
     RETURNING id, day, time, platform, content_type, title, status, agent, channel, viral_score, hook, created_at`,
    [
      `schedule_${randomUUID()}`,
      day,
      normalizedTime,
      platform,
      type,
      typeof title === 'string' && title.trim() ? title.trim() : `${day} ${normalizedTime}`,
      typeof agent === 'string' ? agent.trim() || null : null,
      typeof channel === 'string' ? channel.trim() || 'default' : 'default',
      typeof hook === 'string' ? hook.trim() || null : null,
      createdAt
    ]
  );

  return res.status(201).json({ success: true, data: toSchedule(result.rows[0]) });
}

async function handlePut(req: NextApiRequest, res: NextApiResponse) {
  const { id } = req.query;
  if (typeof id !== 'string' || !id) return res.status(400).json({ error: 'Schedule ID required' });

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const assignments: string[] = [];
  const values: unknown[] = [];
  const add = (column: string, value: unknown) => {
    values.push(value);
    assignments.push(`${column} = $${values.length}`);
  };

  if (body.status !== undefined) {
    if (!isOneOf(STATUSES, body.status)) return res.status(400).json({ error: 'Invalid status' });
    add('status', body.status);
  }
  if (body.title !== undefined) {
    if (!validOptionalText(body.title, 200) || typeof body.title !== 'string') return res.status(400).json({ error: 'Invalid title' });
    add('title', body.title.trim() || null);
  }
  if (body.time !== undefined) {
    const normalizedTime = normalizeTime(body.time);
    if (!normalizedTime) return res.status(400).json({ error: 'Invalid time; expected HH:mm' });
    add('time', normalizedTime);
  }
  if (body.type !== undefined) {
    if (!isOneOf(CONTENT_TYPES, body.type)) return res.status(400).json({ error: 'Invalid content type' });
    add('content_type', body.type);
  }
  if (assignments.length === 0) return res.status(400).json({ error: 'No valid fields to update' });

  values.push(id);
  const result = await getPostgresPool().query<ScheduleRow>(
    `UPDATE content_schedules SET ${assignments.join(', ')}, updated_at = NOW()
     WHERE id = $${values.length}
     RETURNING id, day, time, platform, content_type, title, status, agent, channel, viral_score, hook, created_at`,
    values
  );
  if (!result.rows[0]) return res.status(404).json({ error: 'Schedule not found' });
  return res.status(200).json({ success: true, data: toSchedule(result.rows[0]) });
}

async function handleDelete(req: NextApiRequest, res: NextApiResponse) {
  const { id } = req.query;
  if (typeof id !== 'string' || !id) return res.status(400).json({ error: 'Schedule ID required' });

  const result = await getPostgresPool().query<ScheduleRow>(
    `DELETE FROM content_schedules WHERE id = $1
     RETURNING id, day, time, platform, content_type, title, status, agent, channel, viral_score, hook, created_at`,
    [id]
  );
  if (!result.rows[0]) return res.status(404).json({ error: 'Schedule not found' });
  return res.status(200).json({ success: true, message: `Schedule ${id} removed`, data: toSchedule(result.rows[0]) });
}
