import { Pool } from 'pg';

declare global {
  // Reuse one small pool across warm serverless invocations.
  // eslint-disable-next-line no-var
  var __dashboardPostgresPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __dashboardAnalyticsSchema: Promise<void> | undefined;
  // eslint-disable-next-line no-var
  var __dashboardViralSchema: Promise<void> | undefined;
}

function getPool(): Pool {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not configured');
  }

  if (!globalThis.__dashboardPostgresPool) {
    globalThis.__dashboardPostgresPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 1,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 8_000,
      query_timeout: 12_000,
      application_name: 'monetization-dashboard'
    });
  }

  return globalThis.__dashboardPostgresPool;
}

export function getPostgresPool(): Pool {
  return getPool();
}

async function ensureAnalyticsSchema(): Promise<void> {
  if (!globalThis.__dashboardAnalyticsSchema) {
    globalThis.__dashboardAnalyticsSchema = getPool().query(`
      CREATE TABLE IF NOT EXISTS channel_analytics_snapshots (
        channel_id TEXT NOT NULL,
        platform TEXT NOT NULL,
        channel_name TEXT NOT NULL,
        captured_at TIMESTAMPTZ NOT NULL,
        follower_count BIGINT,
        view_count BIGINT,
        content_count BIGINT,
        PRIMARY KEY (channel_id, captured_at)
      );
    `).then(() => getPool().query(`
      CREATE INDEX IF NOT EXISTS channel_analytics_snapshots_time_idx
        ON channel_analytics_snapshots (captured_at DESC)
    `)).then(() => undefined).catch(error => {
      globalThis.__dashboardAnalyticsSchema = undefined;
      throw error;
    });
  }

  await globalThis.__dashboardAnalyticsSchema;
}

export interface PublicChannelSnapshot {
  id: string;
  name: string;
  platform: string;
  followers: number | null;
  views: number | null;
  videoCount: number | null;
  mediaCount: number | null;
  dataSource: string;
}

export async function savePublicChannelSnapshots(channels: PublicChannelSnapshot[]): Promise<number> {
  const liveChannels = channels.filter(channel =>
    (channel.platform === 'youtube' && channel.dataSource === 'youtube-data-api') ||
    (channel.platform === 'instagram' && channel.dataSource === 'instagram-graph-api')
  );
  if (liveChannels.length === 0) return 0;

  await ensureAnalyticsSchema();
  const pool = getPool();
  const client = await pool.connect();
  const capturedAt = new Date();

  try {
    await client.query('BEGIN');
    for (const channel of liveChannels) {
      await client.query(
        `INSERT INTO channel_analytics_snapshots
          (channel_id, platform, channel_name, captured_at, follower_count, view_count, content_count)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (channel_id, captured_at) DO UPDATE SET
          channel_name = EXCLUDED.channel_name,
          follower_count = EXCLUDED.follower_count,
          view_count = EXCLUDED.view_count,
          content_count = EXCLUDED.content_count`,
        [channel.id, channel.platform, channel.name, capturedAt, channel.followers, channel.views, channel.videoCount ?? channel.mediaCount]
      );
    }
    await client.query('COMMIT');
    return liveChannels.length;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function getPublicChannelGrowth(since: Date): Promise<Map<string, number>> {
  await ensureAnalyticsSchema();
  const result = await getPool().query<{
    channel_id: string;
    samples: string;
    first_count: string | null;
    last_count: string | null;
  }>(`
    SELECT
      channel_id,
      COUNT(follower_count)::text AS samples,
      (ARRAY_AGG(follower_count ORDER BY captured_at ASC))[1]::text AS first_count,
      (ARRAY_AGG(follower_count ORDER BY captured_at DESC))[1]::text AS last_count
    FROM channel_analytics_snapshots
    WHERE captured_at >= $1 AND follower_count IS NOT NULL
    GROUP BY channel_id
    HAVING COUNT(follower_count) >= 2
      AND MAX(captured_at) - MIN(captured_at) >= INTERVAL '23 hours'
  `, [since]);

  const growthByChannel = new Map<string, number>();
  for (const row of result.rows) {
    const first = Number(row.first_count);
    const last = Number(row.last_count);
    if (Number.isFinite(first) && first > 0 && Number.isFinite(last)) {
      growthByChannel.set(row.channel_id, Math.round(((last - first) / first) * 10_000) / 100);
    }
  }
  return growthByChannel;
}

export async function getViewsTimeSeries(since: Date): Promise<Array<{
  timestamp: string;
  platform: string;
  views: number;
}>> {
  await ensureAnalyticsSchema();
  const result = await getPool().query<{
    timestamp: string;
    platform: string;
    views: string;
  }>(`
    WITH ordered_snapshots AS (
      SELECT
        channel_id,
        platform,
        captured_at,
        view_count,
        LAG(view_count) OVER (PARTITION BY channel_id ORDER BY captured_at) AS previous_view_count
      FROM channel_analytics_snapshots
      WHERE platform = 'youtube' AND captured_at >= $1::timestamptz - INTERVAL '2 hours'
    ), hourly_deltas AS (
      SELECT
        date_trunc('hour', captured_at) AS hour,
        platform,
        GREATEST(view_count - previous_view_count, 0) AS views_gained
      FROM ordered_snapshots
      WHERE captured_at >= $1 AND previous_view_count IS NOT NULL AND view_count IS NOT NULL
    )
    SELECT
      to_char(hour AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:00') AS timestamp,
      platform,
      SUM(views_gained)::text AS views
    FROM hourly_deltas
    GROUP BY hour, platform
    ORDER BY hour, platform
  `, [since]);

  return result.rows.map(row => ({
    timestamp: row.timestamp,
    platform: row.platform,
    views: Number(row.views)
  }));
}

export interface ViralDiscoverySnapshot {
  targetChannelId: string;
  targetChannelName: string;
  videoId: string;
  title: string;
  creatorChannelId: string;
  creatorChannelTitle: string;
  publishedAt: Date;
  thumbnailUrl: string | null;
  viewCount: number;
  likeCount: number | null;
  commentCount: number | null;
  viewsPerHour: number;
  engagementRate: number | null;
  viralScore: number;
  capturedAt: Date;
}

async function ensureViralSchema(): Promise<void> {
  if (!globalThis.__dashboardViralSchema) {
    globalThis.__dashboardViralSchema = getPool().query(`
      CREATE TABLE IF NOT EXISTS viral_discovery_snapshots (
        target_channel_id TEXT NOT NULL,
        target_channel_name TEXT NOT NULL,
        video_id TEXT NOT NULL,
        title TEXT NOT NULL,
        creator_channel_id TEXT NOT NULL,
        creator_channel_title TEXT NOT NULL,
        published_at TIMESTAMPTZ NOT NULL,
        thumbnail_url TEXT,
        view_count BIGINT NOT NULL,
        like_count BIGINT,
        comment_count BIGINT,
        views_per_hour DOUBLE PRECISION NOT NULL,
        engagement_rate DOUBLE PRECISION,
        viral_score DOUBLE PRECISION NOT NULL,
        captured_at TIMESTAMPTZ NOT NULL,
        PRIMARY KEY (target_channel_id, video_id, captured_at)
      )
    `).then(() => getPool().query(`
      CREATE INDEX IF NOT EXISTS viral_discovery_snapshots_captured_idx
        ON viral_discovery_snapshots (captured_at DESC, viral_score DESC)
    `)).then(() => undefined).catch(error => {
      globalThis.__dashboardViralSchema = undefined;
      throw error;
    });
  }

  await globalThis.__dashboardViralSchema;
}

export async function saveViralDiscoveries(snapshots: ViralDiscoverySnapshot[]): Promise<number> {
  if (snapshots.length === 0) return 0;

  await ensureViralSchema();
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    for (const item of snapshots) {
      await client.query(
        `INSERT INTO viral_discovery_snapshots (
          target_channel_id, target_channel_name, video_id, title,
          creator_channel_id, creator_channel_title, published_at, thumbnail_url,
          view_count, like_count, comment_count, views_per_hour,
          engagement_rate, viral_score, captured_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
        ON CONFLICT (target_channel_id, video_id, captured_at) DO UPDATE SET
          title = EXCLUDED.title,
          creator_channel_title = EXCLUDED.creator_channel_title,
          thumbnail_url = EXCLUDED.thumbnail_url,
          view_count = EXCLUDED.view_count,
          like_count = EXCLUDED.like_count,
          comment_count = EXCLUDED.comment_count,
          views_per_hour = EXCLUDED.views_per_hour,
          engagement_rate = EXCLUDED.engagement_rate,
          viral_score = EXCLUDED.viral_score`,
        [
          item.targetChannelId, item.targetChannelName, item.videoId, item.title,
          item.creatorChannelId, item.creatorChannelTitle, item.publishedAt, item.thumbnailUrl,
          item.viewCount, item.likeCount, item.commentCount, item.viewsPerHour,
          item.engagementRate, item.viralScore, item.capturedAt
        ]
      );
    }

    // The cron refreshes public YouTube data every two hours. Keep a bounded history.
    await client.query(`DELETE FROM viral_discovery_snapshots WHERE captured_at < NOW() - INTERVAL '30 days'`);
    await client.query('COMMIT');
    return snapshots.length;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function getRecentViralDiscoveries(options: {
  since: Date;
  targetChannelId?: string;
  limit: number;
}): Promise<ViralDiscoverySnapshot[]> {
  await ensureViralSchema();
  const result = await getPool().query<{
    target_channel_id: string;
    target_channel_name: string;
    video_id: string;
    title: string;
    creator_channel_id: string;
    creator_channel_title: string;
    published_at: Date;
    thumbnail_url: string | null;
    view_count: string;
    like_count: string | null;
    comment_count: string | null;
    views_per_hour: string;
    engagement_rate: string | null;
    viral_score: string;
    captured_at: Date;
  }>(`
    WITH latest AS (
      SELECT DISTINCT ON (target_channel_id, video_id)
        target_channel_id, target_channel_name, video_id, title,
        creator_channel_id, creator_channel_title, published_at, thumbnail_url,
        view_count, like_count, comment_count, views_per_hour,
        engagement_rate, viral_score, captured_at
      FROM viral_discovery_snapshots
      WHERE captured_at >= $1
        AND ($2::text IS NULL OR target_channel_id = $2)
      ORDER BY target_channel_id, video_id, captured_at DESC
    )
    SELECT * FROM latest
    ORDER BY viral_score DESC, views_per_hour DESC, published_at DESC
    LIMIT $3
  `, [options.since, options.targetChannelId ?? null, options.limit]);

  return result.rows.map(row => ({
    targetChannelId: row.target_channel_id,
    targetChannelName: row.target_channel_name,
    videoId: row.video_id,
    title: row.title,
    creatorChannelId: row.creator_channel_id,
    creatorChannelTitle: row.creator_channel_title,
    publishedAt: row.published_at,
    thumbnailUrl: row.thumbnail_url,
    viewCount: Number(row.view_count),
    likeCount: row.like_count == null ? null : Number(row.like_count),
    commentCount: row.comment_count == null ? null : Number(row.comment_count),
    viewsPerHour: Number(row.views_per_hour),
    engagementRate: row.engagement_rate == null ? null : Number(row.engagement_rate),
    viralScore: Number(row.viral_score),
    capturedAt: row.captured_at
  }));
}
