import { getPostgresPool } from './postgres';

export type SchedulePlatform = 'youtube' | 'instagram' | 'tiktok' | 'cross';
export type ScheduleContentType = 'short' | 'main-video' | 'reel' | 'post' | 'community';
export type ScheduleStatus = 'pending' | 'scheduled' | 'processing' | 'posted' | 'failed' | 'completed';

export interface ContentScheduleRow {
  id: string;
  day: string;
  time: string;
  platform: SchedulePlatform;
  content_type: ScheduleContentType;
  title: string | null;
  status: ScheduleStatus;
  agent: string | null;
  channel: string;
  viral_score: number | null;
  hook: string | null;
  scheduled_at: Date | null;
  media_url: string | null;
  caption: string | null;
  meta_container_id: string | null;
  publish_attempts: number;
  claimed_at: Date | null;
  last_error: string | null;
  published_media_id: string | null;
  published_at: Date | null;
  created_at: Date;
}

declare global {
  // eslint-disable-next-line no-var
  var __contentScheduleSchema: Promise<void> | undefined;
}

export async function ensureContentScheduleSchema(): Promise<void> {
  if (!globalThis.__contentScheduleSchema) {
    globalThis.__contentScheduleSchema = (async () => {
      const pool = getPostgresPool();
      await pool.query(`
        CREATE TABLE IF NOT EXISTS content_schedules (
          id TEXT PRIMARY KEY,
          day TEXT NOT NULL CHECK (day IN ('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday')),
          time TEXT NOT NULL,
          platform TEXT NOT NULL CHECK (platform IN ('youtube', 'instagram', 'tiktok', 'cross')),
          content_type TEXT NOT NULL CHECK (content_type IN ('short', 'main-video', 'reel', 'post', 'community')),
          title TEXT,
          status TEXT NOT NULL,
          agent TEXT,
          channel TEXT NOT NULL,
          viral_score DOUBLE PRECISION,
          hook TEXT,
          scheduled_at TIMESTAMPTZ,
          media_url TEXT,
          caption TEXT,
          meta_container_id TEXT,
          publish_attempts INTEGER NOT NULL DEFAULT 0,
          claimed_at TIMESTAMPTZ,
          last_error TEXT,
          published_media_id TEXT,
          published_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);

      // Additive migrations preserve legacy weekly schedule rows.
      await pool.query(`
        ALTER TABLE content_schedules ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMPTZ;
        ALTER TABLE content_schedules ADD COLUMN IF NOT EXISTS media_url TEXT;
        ALTER TABLE content_schedules ADD COLUMN IF NOT EXISTS caption TEXT;
        ALTER TABLE content_schedules ADD COLUMN IF NOT EXISTS meta_container_id TEXT;
        ALTER TABLE content_schedules ADD COLUMN IF NOT EXISTS publish_attempts INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE content_schedules ADD COLUMN IF NOT EXISTS claimed_at TIMESTAMPTZ;
        ALTER TABLE content_schedules ADD COLUMN IF NOT EXISTS last_error TEXT;
        ALTER TABLE content_schedules ADD COLUMN IF NOT EXISTS published_media_id TEXT;
        ALTER TABLE content_schedules ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;
      `);
      await pool.query(`
        DO $$
        DECLARE status_constraint_definition TEXT;
        BEGIN
          SELECT pg_get_constraintdef(oid) INTO status_constraint_definition
          FROM pg_constraint
          WHERE conrelid = 'content_schedules'::regclass
            AND conname = 'content_schedules_status_check';

          IF status_constraint_definition IS NULL OR POSITION('processing' IN status_constraint_definition) = 0 THEN
            ALTER TABLE content_schedules DROP CONSTRAINT IF EXISTS content_schedules_status_check;
            ALTER TABLE content_schedules ADD CONSTRAINT content_schedules_status_check
              CHECK (status IN ('pending', 'scheduled', 'processing', 'posted', 'failed', 'completed'));
          END IF;
        END $$
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS content_schedules_due_idx
          ON content_schedules (scheduled_at, claimed_at)
          WHERE status IN ('scheduled', 'processing')
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS content_schedules_filter_idx
          ON content_schedules (day, platform, status, content_type)
      `);
    })().catch(error => {
      globalThis.__contentScheduleSchema = undefined;
      throw error;
    });
  }
  await globalThis.__contentScheduleSchema;
}

const SCHEDULE_COLUMNS = `id, day, time, platform, content_type, title, status, agent, channel,
  viral_score, hook, scheduled_at, media_url, caption, meta_container_id, publish_attempts,
  claimed_at, last_error, published_media_id, published_at, created_at`;
const CLAIMED_SCHEDULE_COLUMNS = `id AS id, day AS day, time AS time,
  platform AS platform, content_type AS content_type, title AS title,
  status AS status, agent AS agent, channel AS channel,
  viral_score AS viral_score, hook AS hook, scheduled_at AS scheduled_at,
  media_url AS media_url, caption AS caption,
  meta_container_id AS meta_container_id, publish_attempts AS publish_attempts,
  claimed_at AS claimed_at, last_error AS last_error,
  published_media_id AS published_media_id, published_at AS published_at,
  created_at AS created_at`;

/** Claims a small batch with a database lease, so concurrent cron invocations cannot publish the same rows.
 *
 * The query transitions due 'pending'/'scheduled' rows to 'processing' atomically.
 * Rows already in 'processing' are re-claimed when their lease is stale, so a
 * crashed or timed-out invocation can never leave a row stuck forever:
 * - Instagram: 2 minutes (Meta container status polling)
 * - YouTube: 15 minutes (long resumable upload)
 * Instagram poll claims do not increment publish_attempts when a Meta container
 * already exists, because repeated status polls are not failed attempts.
 */
export async function claimDueInstagramReels(limit = 5): Promise<ContentScheduleRow[]> {
  await ensureContentScheduleSchema();
  const result = await getPostgresPool().query<ContentScheduleRow>(`
    UPDATE content_schedules
    SET status = 'processing',
        claimed_at = NOW(),
        publish_attempts = publish_attempts + CASE WHEN meta_container_id IS NULL THEN 1 ELSE 0 END,
        updated_at = NOW()
    WHERE id IN (
      SELECT id
      FROM content_schedules
      WHERE platform = 'instagram'
        AND content_type = 'reel'
        AND media_url IS NOT NULL
        AND caption IS NOT NULL
        AND (
          (status IN ('pending', 'scheduled') AND scheduled_at <= NOW())
          OR (status = 'processing' AND claimed_at IS NOT NULL AND claimed_at < NOW() - INTERVAL '2 minutes')
        )
      ORDER BY scheduled_at ASC
      LIMIT $1
    )
    RETURNING ${CLAIMED_SCHEDULE_COLUMNS}
  `, [Math.max(1, Math.min(10, Math.floor(limit)))]);
  return result.rows;
}

/** Claims a small batch of YouTube Shorts for publishing, with database lease for idempotency.
 * Due 'pending'/'scheduled' rows are claimed, and stale 'processing' rows are
 * reclaimed after 15 minutes so interrupted uploads are retried.
 */
export async function claimDueYouTubeShorts(limit = 5): Promise<ContentScheduleRow[]> {
  await ensureContentScheduleSchema();
  const result = await getPostgresPool().query<ContentScheduleRow>(`
    UPDATE content_schedules
    SET status = 'processing',
        claimed_at = NOW(),
        publish_attempts = publish_attempts + 1,
        updated_at = NOW()
    WHERE id IN (
      SELECT id
      FROM content_schedules
      WHERE platform = 'youtube'
        AND content_type = 'short'
        AND media_url IS NOT NULL
        AND caption IS NOT NULL
        AND channel IS NOT NULL
        AND (
          (status IN ('pending', 'scheduled') AND scheduled_at <= NOW())
          OR (status = 'processing' AND claimed_at IS NOT NULL AND claimed_at < NOW() - INTERVAL '15 minutes')
        )
      ORDER BY scheduled_at ASC
      LIMIT $1
    )
    RETURNING ${CLAIMED_SCHEDULE_COLUMNS}
  `, [Math.max(1, Math.min(10, Math.floor(limit)))]);
  return result.rows;
}

export async function getDueScheduleBlockers(limit = 200): Promise<Array<{
  platform: SchedulePlatform;
  content_type: ScheduleContentType;
  status: ScheduleStatus;
  channel: string | null;
  scheduled_at: Date | null;
  media_url: string | null;
  caption: string | null;
}>> {
  await ensureContentScheduleSchema();
  const result = await getPostgresPool().query(`
    SELECT platform, content_type, status, channel, scheduled_at, media_url, caption
    FROM content_schedules
    WHERE status IN ('pending', 'scheduled', 'processing')
      AND (scheduled_at IS NULL OR scheduled_at <= NOW())
    ORDER BY created_at ASC
    LIMIT $1
  `, [Math.max(1, Math.min(500, Math.floor(limit)))]);
  return result.rows;
}

export async function updateContentSchedule(
  id: string,
  update: Partial<Pick<ContentScheduleRow,
    'day' | 'time' | 'content_type' | 'title' | 'status' | 'scheduled_at' | 'media_url' | 'caption' |
    'meta_container_id' | 'publish_attempts' | 'claimed_at' | 'last_error' |
    'published_media_id' | 'published_at'>>,
  expectedStatuses?: readonly ScheduleStatus[]
): Promise<ContentScheduleRow | null> {
  await ensureContentScheduleSchema();
  const columns: Array<[keyof typeof update, string]> = [
    ['status', 'status'],
    ['meta_container_id', 'meta_container_id'],
    ['publish_attempts', 'publish_attempts'],
    ['claimed_at', 'claimed_at'],
    ['last_error', 'last_error'],
    ['published_media_id', 'published_media_id'],
    ['published_at', 'published_at']
  ];
  const assignments: string[] = [];
  const values: unknown[] = [];
  for (const [key, column] of columns) {
    if (update[key] === undefined) continue;
    values.push(update[key]);
    assignments.push(`${column} = $${values.length}`);
  }
  for (const [key, column] of [
    ['day', 'day'],
    ['time', 'time'],
    ['content_type', 'content_type'],
    ['title', 'title'],
    ['scheduled_at', 'scheduled_at'],
    ['media_url', 'media_url'],
    ['caption', 'caption']
  ] as const) {
    if (update[key] === undefined) continue;
    values.push(update[key]);
    assignments.push(`${column} = $${values.length}`);
  }
  if (assignments.length === 0) return null;
  assignments.push('updated_at = NOW()');
  values.push(id);
  const idParameter = values.length;
  const statusGuard = expectedStatuses
    ? ` AND status = ANY($${idParameter + 1}::text[])`
    : '';
  if (expectedStatuses) values.push([...expectedStatuses]);
  const result = await getPostgresPool().query<ContentScheduleRow>(
    `UPDATE content_schedules SET ${assignments.join(', ')} WHERE id = $${idParameter}${statusGuard} RETURNING ${SCHEDULE_COLUMNS}`,
    values
  );
  return result.rows[0] ?? null;
}

export async function deleteContentSchedule(id: string): Promise<ContentScheduleRow | null> {
  await ensureContentScheduleSchema();
  const result = await getPostgresPool().query<ContentScheduleRow>(
    `DELETE FROM content_schedules WHERE id = $1 AND status NOT IN ('processing', 'posted', 'completed') RETURNING ${SCHEDULE_COLUMNS}`,
    [id]
  );
  return result.rows[0] ?? null;
}

export async function listContentSchedules(options: {
  id?: string;
  day?: string;
  platform?: string;
  status?: string;
  type?: string;
}): Promise<ContentScheduleRow[]> {
  await ensureContentScheduleSchema();
  const conditions: string[] = [];
  const values: string[] = [];
  for (const [column, value] of [
    ['id', options.id],
    ['day', options.day],
    ['platform', options.platform],
    ['status', options.status],
    ['content_type', options.type]
  ] as const) {
    if (value !== undefined) {
      values.push(value);
      conditions.push(`${column} = $${values.length}`);
    }
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const result = await getPostgresPool().query<ContentScheduleRow>(
    `SELECT ${SCHEDULE_COLUMNS} FROM content_schedules ${where} ORDER BY created_at DESC`,
    values
  );
  return result.rows;
}

export async function createContentSchedule(input: {
  id: string;
  day: string;
  time: string;
  platform: SchedulePlatform;
  type: ScheduleContentType;
  title: string;
  status: ScheduleStatus;
  agent: string | null;
  channel: string;
  hook: string | null;
  scheduledAt: Date | null;
  mediaUrl: string | null;
  caption: string | null;
}): Promise<ContentScheduleRow> {
  await ensureContentScheduleSchema();
  const result = await getPostgresPool().query<ContentScheduleRow>(`
    INSERT INTO content_schedules (
      id, day, time, platform, content_type, title, status, agent, channel, hook,
      scheduled_at, media_url, caption
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
    RETURNING ${SCHEDULE_COLUMNS}
  `, [
    input.id, input.day, input.time, input.platform, input.type, input.title,
    input.status, input.agent, input.channel, input.hook,
    input.scheduledAt, input.mediaUrl, input.caption
  ]);
  return result.rows[0];
}

/** Checks if a schedule already exists for the same channel and local date
 * with a status that would prevent duplicate posting (scheduled, published, posted).
 * Uses channel name matching since media URLs are generated as channelKey_timestamp.mp4
 * and don't contain format-related metadata.
 */
export async function hasSameDaySchedule({
  channel,
  localDate,
}: {
  channel: string;
  localDate: string;
}): Promise<boolean> {
  await ensureContentScheduleSchema();
  const result = await getPostgresPool().query(
    `SELECT COUNT(*) FROM content_schedules
     WHERE channel = $1
       AND scheduled_at::date = $2
       AND status IN ('scheduled', 'published', 'posted')`,
    [channel, localDate]
  );
  return result.rows[0].count > 0;
}
