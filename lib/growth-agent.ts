import { getPostgresPool } from './postgres';
import { ensureContentScheduleSchema } from './content-schedule-store';
import { getActiveInstagramAccessToken } from './instagram-token';

/**
 * Growth tracking + optimization agent.
 *
 * Stores per-post metric snapshots in `post_metrics` and LLM-generated
 * channel learnings in `growth_insights`. Both tables live in the same
 * Postgres database used by content_schedules (DATABASE_URL).
 */

export interface PostMetricRow {
  scheduleId: string;
  platform: string;
  channel: string;
  mediaId: string;
  title: string | null;
  hook: string | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  engagementRate: number | null;
  publishedAt: Date | null;
  capturedAt: Date;
}

export interface GrowthInsightRecord {
  channel: string;
  winningHooks: string[];
  avoidPatterns: string[];
  bestPostingHour: number | null;
  idealDurationSec: number | null;
  nextTopics: string[];
  summary: string | null;
  sampleSize: number;
  computedAt: Date;
  style: string | null;
  styleReason: string | null;
}

export interface GrowthAnalyticsResult {
  postMetricsRecorded: number;
  youtubeFetched: number;
  instagramFetched: number;
  insightsGenerated: Array<{ channel: string; sampleSize: number; insight: GrowthInsightRecord }>;
  channelsSkipped: Array<{ channel: string; reason: string }>;
  errors: string[];
}

declare global {
  // eslint-disable-next-line no-var
  var __growthAgentSchema: Promise<void> | undefined;
}

// ---------------------------------------------------------------------------
// Channel normalization (schedules use names like NEXUSNODE, NATKHAAT_TOONS)
// ---------------------------------------------------------------------------

export function normalizeChannelKey(raw: string | null | undefined): string {
  const compact = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!compact) return 'unknown';
  if (compact.startsWith('NEXUSNODE')) return 'nexusnode';
  if (compact.startsWith('ACADEMICBIOHACKER')) return 'academic_biohacker';
  if (compact.startsWith('NATKHAATTOONS') || compact.startsWith('NATKHATTOONS')) return 'natkhat_toons';
  if (compact.startsWith('CLIPNEST')) return 'clipnest7876';
  return compact.toLowerCase();
}

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

export async function ensureGrowthSchema(): Promise<void> {
  if (!globalThis.__growthAgentSchema) {
    globalThis.__growthAgentSchema = (async () => {
      const pool = getPostgresPool();
      await pool.query(`
        CREATE TABLE IF NOT EXISTS post_metrics (
          id BIGSERIAL PRIMARY KEY,
          schedule_id TEXT NOT NULL,
          platform TEXT NOT NULL,
          channel TEXT NOT NULL,
          media_id TEXT NOT NULL,
          title TEXT,
          views BIGINT,
          likes BIGINT,
          comments BIGINT,
          engagement_rate DOUBLE PRECISION,
          captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE (schedule_id, captured_at)
        )
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS post_metrics_channel_captured_idx
          ON post_metrics (channel, captured_at DESC)
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS growth_insights (
          id BIGSERIAL PRIMARY KEY,
          channel TEXT NOT NULL,
          winning_hooks JSONB NOT NULL DEFAULT '[]'::jsonb,
          avoid_patterns JSONB NOT NULL DEFAULT '[]'::jsonb,
          best_posting_hour INTEGER,
          ideal_duration_sec INTEGER,
          next_topics JSONB NOT NULL DEFAULT '[]'::jsonb,
          summary TEXT,
          sample_size INTEGER NOT NULL DEFAULT 0,
          computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          style TEXT,
          style_reason TEXT
        )
      `);
      // Add columns to existing tables (idempotent)
      await pool.query(`ALTER TABLE growth_insights ADD COLUMN IF NOT EXISTS style TEXT`);
      await pool.query(`ALTER TABLE growth_insights ADD COLUMN IF NOT EXISTS style_reason TEXT`);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS growth_insights_channel_time_idx
          ON growth_insights (channel, computed_at DESC)
      `);
    })().catch((error) => {
      globalThis.__growthAgentSchema = undefined;
      throw error;
    });
  }
  await globalThis.__growthAgentSchema;
}

// ---------------------------------------------------------------------------
// Platform metric fetchers
// ---------------------------------------------------------------------------

interface PlatformMetrics {
  views: number | null;
  likes: number | null;
  comments: number | null;
}

async function fetchJson(url: string, timeoutMs = 20000): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = payload && payload.error && payload.error.message
        ? payload.error.message
        : `HTTP ${response.status}`;
      throw new Error(message);
    }
    return payload;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchYouTubeStats(mediaIds: string[]): Promise<Map<string, PlatformMetrics>> {
  const out = new Map<string, PlatformMetrics>();
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey || mediaIds.length === 0) return out;

  for (let i = 0; i < mediaIds.length; i += 50) {
    const batch = mediaIds.slice(i, i + 50);
    const url = new URL('https://www.googleapis.com/youtube/v3/videos');
    url.searchParams.set('part', 'statistics');
    url.searchParams.set('id', batch.join(','));
    url.searchParams.set('key', apiKey);
    const payload = await fetchJson(url.toString());
    const items = Array.isArray(payload.items) ? payload.items : [];
    for (const item of items) {
      const stats = item && item.statistics ? item.statistics : {};
      const id = String(item.id || '');
      if (!id) continue;
      out.set(id, {
        views: stats.viewCount != null ? Number(stats.viewCount) : null,
        likes: stats.likeCount != null ? Number(stats.likeCount) : null,
        comments: stats.commentCount != null ? Number(stats.commentCount) : null,
      });
    }
  }
  return out;
}

async function fetchInstagramStats(
  mediaId: string,
  token: string,
  host: string,
  version: string
): Promise<PlatformMetrics> {
  const base = `https://${host}/${version}/${encodeURIComponent(mediaId)}`;
  const tokenParam = `access_token=${encodeURIComponent(token)}`;
  const fieldsPayload = await fetchJson(`${base}?fields=like_count,comments_count&${tokenParam}`);
  const metrics: PlatformMetrics = {
    views: null,
    likes: fieldsPayload.like_count != null ? Number(fieldsPayload.like_count) : null,
    comments: fieldsPayload.comments_count != null ? Number(fieldsPayload.comments_count) : null,
  };

  const tryInsights = async (metric: string): Promise<number | null> => {
    try {
      const payload = await fetchJson(`${base}/insights?metric=${metric}&${tokenParam}`);
      const list = Array.isArray(payload.data) ? payload.data : [];
      for (const item of list) {
        if (!item || item.name !== metric) continue;
        const values = Array.isArray(item.values) ? item.values : [];
        const value = values.length ? Number(values[values.length - 1].value) : NaN;
        if (Number.isFinite(value)) return value;
      }
    } catch {
      // Insights can be unavailable for some media types or API versions.
    }
    return null;
  };

  if (host === 'graph.facebook.com') {
    metrics.views = (await tryInsights('views')) ?? (await tryInsights('plays'));
  }
  return metrics;
}

// ---------------------------------------------------------------------------
// Schedule / metrics collection
// ---------------------------------------------------------------------------

/**
 * Reads the latest critic report for a channel from studio/jobs/ if available.
 * Returns the style and styleReason from the most recent PASS report, or null.
 */
async function readLatestCriticReport(channel: string): Promise<{ style: string | null; styleReason: string | null } | null> {
  try {
    const fs = await import('fs');
    const path = await import('path');
    const studioDir = path.join(process.cwd(), 'studio', 'jobs');
    if (!fs.existsSync(studioDir)) return null;
    const dirs = fs.readdirSync(studioDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
    // Filter to channel-specific jobs
    const channelJobs = dirs.filter((d) => d.toLowerCase().startsWith(channel.toLowerCase().replace(/[^a-z0-9]/g, '')));
    if (channelJobs.length === 0) return null;
    // Sort by name (timestamp suffix) descending to get latest
    channelJobs.sort((a, b) => b.localeCompare(a));
    for (const jobDir of channelJobs) {
      const reportPath = path.join(studioDir, jobDir, '05_critic_report.json');
      if (!fs.existsSync(reportPath)) continue;
      try {
        const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
        if (report.status === 'PASS' && (report.style || report.styleReason)) {
          return { style: report.style || null, styleReason: report.styleReason || null };
        }
      } catch {
        // Skip unreadable report
      }
    }
    return null;
  } catch {
    return null;
  }
}

interface PostedScheduleRow {
  id: string;
  platform: string;
  channel: string;
  title: string | null;
  hook: string | null;
  published_media_id: string;
  published_at: Date | null;
  created_at: Date;
}

async function listPostedSchedules(limit = 200): Promise<PostedScheduleRow[]> {
  await ensureContentScheduleSchema();
  const result = await getPostgresPool().query<PostedScheduleRow>(
    `SELECT id, platform, channel, title, hook, published_media_id, published_at, created_at
     FROM content_schedules
     WHERE status = 'posted'
       AND published_media_id IS NOT NULL
       AND published_media_id <> ''
       AND channel IS NOT NULL
     ORDER BY COALESCE(published_at, created_at) DESC
     LIMIT $1`,
    [Math.max(1, Math.min(500, Math.floor(limit)))]
  );
  return result.rows;
}

export async function collectPostMetrics(): Promise<{
  recorded: number;
  youtubeFetched: number;
  instagramFetched: number;
  errors: string[];
}> {
  await ensureGrowthSchema();
  const errors: string[] = [];
  const schedules = await listPostedSchedules(200);
  if (schedules.length === 0) {
    return { recorded: 0, youtubeFetched: 0, instagramFetched: 0, errors };
  }

  const youtubeRows = schedules.filter((row) => row.platform === 'youtube');
  const instagramRows = schedules.filter((row) => row.platform === 'instagram');

  let youtubeStats = new Map<string, PlatformMetrics>();
  if (youtubeRows.length > 0) {
    try {
      youtubeStats = await fetchYouTubeStats(youtubeRows.map((row) => row.published_media_id));
    } catch (error) {
      errors.push(`YouTube metrics: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }

  let instagramToken: string | undefined;
  try {
    instagramToken = await getActiveInstagramAccessToken();
  } catch (error) {
    errors.push(`Instagram token: ${error instanceof Error ? error.message : 'unknown error'}`);
  }
  const host = process.env.INSTAGRAM_GRAPH_API_HOST || 'graph.facebook.com';
  const version = process.env.INSTAGRAM_GRAPH_API_VERSION || 'v27.0';
  const hostValid = ['graph.facebook.com', 'graph.instagram.com'].includes(host) && /^v\d+\.\d+$/.test(version);

  const capturedAt = new Date();
  const pool = getPostgresPool();
  let recorded = 0;
  let youtubeFetched = 0;
  let instagramFetched = 0;

  const save = async (row: PostedScheduleRow, metrics: PlatformMetrics) => {
    if (metrics.views == null && metrics.likes == null && metrics.comments == null) return;
    const likes = metrics.likes ?? 0;
    const comments = metrics.comments ?? 0;
    const views = metrics.views;
    const engagementRate = views != null && views > 0
      ? Math.round(((likes + comments) / views) * 10000) / 100
      : null;
    const channel = normalizeChannelKey(row.channel);
    await pool.query(
      `INSERT INTO post_metrics
        (schedule_id, platform, channel, media_id, title, views, likes, comments, engagement_rate, captured_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (schedule_id, captured_at) DO UPDATE SET
        title = EXCLUDED.title,
        views = EXCLUDED.views,
        likes = EXCLUDED.likes,
        comments = EXCLUDED.comments,
        engagement_rate = EXCLUDED.engagement_rate`,
      [
        row.id, row.platform, channel, row.published_media_id,
        row.title, views, likes, comments, engagementRate, capturedAt,
      ]
    );
    recorded++;
  };

  for (const row of youtubeRows) {
    const metrics = youtubeStats.get(row.published_media_id);
    if (!metrics) continue;
    await save(row, metrics);
    youtubeFetched++;
  }

  if (!instagramToken || !hostValid) {
    if (instagramRows.length > 0) {
      errors.push('Instagram metrics: access token or graph host/version is not configured');
    }
  } else {
    for (const row of instagramRows) {
      try {
        const metrics = await fetchInstagramStats(row.published_media_id, instagramToken, host, version);
        await save(row, metrics);
        instagramFetched++;
      } catch (error) {
        errors.push(`Instagram ${row.id}: ${error instanceof Error ? error.message : 'unknown error'}`);
      }
    }
  }

  return { recorded, youtubeFetched, instagramFetched, errors };
}

// ---------------------------------------------------------------------------
// LLM + insights
// ---------------------------------------------------------------------------

interface LlmConfig {
  provider: 'openrouter' | 'groq' | 'gemini';
  key: string;
  model: string;
}

function resolveLlm(): LlmConfig | null {
  if (process.env.OPENROUTER_API_KEY) {
    return {
      provider: 'openrouter',
      key: process.env.OPENROUTER_API_KEY,
      model: process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini',
    };
  }
  if (process.env.GROQ_API_KEY) {
    return {
      provider: 'groq',
      key: process.env.GROQ_API_KEY,
      model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
    };
  }
  if (process.env.GEMINI_API_KEY) {
    return {
      provider: 'gemini',
      key: process.env.GEMINI_API_KEY,
      model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    };
  }
  return null;
}

async function callLlmText(llm: LlmConfig, system: string, user: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  try {
    if (llm.provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(llm.model)}:generateContent?key=${encodeURIComponent(llm.key)}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
          generationConfig: { temperature: 0.4, responseMimeType: 'application/json' },
        }),
        signal: controller.signal,
      });
      const text = await response.text();
      if (!response.ok) throw new Error(`Gemini HTTP ${response.status}: ${text.slice(0, 300)}`);
      const json = JSON.parse(text);
      const parts = json.candidates?.[0]?.content?.parts;
      const content = Array.isArray(parts) ? parts.map((p: any) => p.text || '').join('') : '';
      if (!content) throw new Error('Gemini returned no content');
      return content;
    }

    const url = llm.provider === 'openrouter'
      ? 'https://openrouter.ai/api/v1/chat/completions'
      : 'https://api.groq.com/openai/v1/chat/completions';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${llm.key}`,
    };
    if (llm.provider === 'openrouter') {
      headers['HTTP-Referer'] = 'https://monetization-dashboard.local';
      headers['X-Title'] = 'Monetization Dashboard Growth Agent';
    }
    const body: Record<string, unknown> = {
      model: llm.model,
      temperature: 0.4,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    };
    if (llm.provider === 'groq') body.response_format = { type: 'json_object' };
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`${llm.provider} HTTP ${response.status}: ${text.slice(0, 300)}`);
    const json = JSON.parse(text);
    const content = json.choices?.[0]?.message?.content;
    if (!content) throw new Error(`${llm.provider} returned no content`);
    return content;
  } finally {
    clearTimeout(timer);
  }
}

function parseJsonObject(text: string): any {
  let s = String(text || '').trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(s);
  } catch {
    const start = s.indexOf('{');
    const end = s.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(s.slice(start, end + 1));
    throw new Error('LLM response was not valid JSON');
  }
}

function asStringArray(value: unknown, max = 8): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((v) => String(v == null ? '' : v).trim()).filter(Boolean).slice(0, max);
}

async function loadLatestPostMetrics(): Promise<PostMetricRow[]> {
  await ensureGrowthSchema();
  const result = await getPostgresPool().query<any>(`
    WITH latest AS (
      SELECT DISTINCT ON (pm.schedule_id)
        pm.schedule_id, pm.platform, pm.channel, pm.media_id, pm.title,
        pm.views, pm.likes, pm.comments, pm.engagement_rate, pm.captured_at
      FROM post_metrics pm
      WHERE pm.captured_at >= NOW() - INTERVAL '30 days'
      ORDER BY pm.schedule_id, pm.captured_at DESC
    )
    SELECT latest.*, cs.hook, cs.published_at
    FROM latest
    LEFT JOIN content_schedules cs ON cs.id = latest.schedule_id
    ORDER BY latest.captured_at DESC
    LIMIT 400
  `);
  return result.rows.map((row: any) => ({
    scheduleId: row.schedule_id,
    platform: row.platform,
    channel: normalizeChannelKey(row.channel),
    mediaId: row.media_id,
    title: row.title,
    hook: row.hook,
    views: row.views == null ? null : Number(row.views),
    likes: row.likes == null ? null : Number(row.likes),
    comments: row.comments == null ? null : Number(row.comments),
    engagementRate: row.engagement_rate == null ? null : Number(row.engagement_rate),
    publishedAt: row.published_at ? new Date(row.published_at) : null,
    capturedAt: new Date(row.captured_at),
  }));
}

export async function saveGrowthInsight(insight: GrowthInsightRecord): Promise<void> {
  await ensureGrowthSchema();
  await getPostgresPool().query(
    `INSERT INTO growth_insights
      (channel, winning_hooks, avoid_patterns, best_posting_hour, ideal_duration_sec, next_topics, summary, sample_size, computed_at, style, style_reason)
     VALUES ($1, $2::jsonb, $3::jsonb, $4, $5, $6::jsonb, $7, $8, $9, $10, $11)`,
    [
      insight.channel,
      JSON.stringify(insight.winningHooks),
      JSON.stringify(insight.avoidPatterns),
      insight.bestPostingHour,
      insight.idealDurationSec,
      JSON.stringify(insight.nextTopics),
      insight.summary,
      insight.sampleSize,
      insight.computedAt,
      insight.style,
      insight.styleReason,
    ]
  );
}

export async function getLatestGrowthInsight(channel: string): Promise<GrowthInsightRecord | null> {
  await ensureGrowthSchema();
  const canonical = normalizeChannelKey(channel);
  const result = await getPostgresPool().query<any>(
    `SELECT channel, winning_hooks, avoid_patterns, best_posting_hour, ideal_duration_sec,
            next_topics, summary, sample_size, computed_at, style, style_reason
     FROM growth_insights
     WHERE channel = $1
     ORDER BY computed_at DESC
     LIMIT 1`,
    [canonical]
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    channel: row.channel,
    winningHooks: asStringArray(row.winning_hooks),
    avoidPatterns: asStringArray(row.avoid_patterns),
    bestPostingHour: row.best_posting_hour == null ? null : Number(row.best_posting_hour),
    idealDurationSec: row.ideal_duration_sec == null ? null : Number(row.ideal_duration_sec),
    nextTopics: asStringArray(row.next_topics),
    summary: row.summary ?? null,
    sampleSize: Number(row.sample_size) || 0,
    computedAt: new Date(row.computed_at),
    style: row.style ?? null,
    styleReason: row.style_reason ?? null,
  };
}

async function generateInsightForChannel(
  llm: LlmConfig,
  channel: string,
  posts: PostMetricRow[],
  style: string | null = null,
  styleReason: string | null = null
): Promise<GrowthInsightRecord> {
  const score = (p: PostMetricRow) => {
    const views = p.views ?? 0;
    const likes = p.likes ?? 0;
    const comments = p.comments ?? 0;
    return views + likes * 12 + comments * 25 + (p.engagementRate ?? 0) * 20;
  };
  const ranked = [...posts].sort((a, b) => score(b) - score(a));
  const top = ranked.slice(0, 3);
  const bottom = ranked.slice(-3).reverse();

  const describe = (p: PostMetricRow) => ({
    title: p.title,
    hook: p.hook,
    platform: p.platform,
    views: p.views,
    likes: p.likes,
    comments: p.comments,
    engagementRatePct: p.engagementRate,
    postedHourUtc: p.publishedAt ? p.publishedAt.getUTCHours() : null,
    postedAt: p.publishedAt ? p.publishedAt.toISOString() : null,
  });

  const hourCounts = new Map<number, number>();
  for (const p of posts) {
    if (!p.publishedAt) continue;
    const h = p.publishedAt.getUTCHours();
    hourCounts.set(h, (hourCounts.get(h) || 0) + 1);
  }

  const system = [
    'You are a short-form video growth analyst.',
    'Return ONLY valid JSON with concrete, specific, actionable findings.',
    'Do not give generic advice. Base every point on the supplied post data.',
  ].join('\n');

  const styleInfo = style
    ? `Active visual style for this channel: ${style}${styleReason ? ` (${styleReason})` : ''}. Consider whether this style contributes to engagement.`
    : '';

  const user = `Channel: ${channel}
Number of posts with metrics: ${posts.length}
${styleInfo ? '\n' + styleInfo + '\n' : ''}
Top performers (best first):
${JSON.stringify(top.map(describe), null, 2)}

Bottom performers (worst last):
${JSON.stringify(bottom.map(describe), null, 2)}

Posted hour distribution (UTC): ${JSON.stringify(Object.fromEntries(hourCounts))}

Produce this exact JSON shape:
{
  "winningHooks": ["specific hook pattern that worked, 3-6 items"],
  "avoidPatterns": ["specific pattern that underperformed, 2-5 items"],
  "bestPostingHour": 0-23 (UTC, or null if unclear),
  "idealDurationSec": number (ideal video length in seconds for this channel),
  "nextTopics": ["5-8 concrete next video ideas or topic angles"],
  "summary": "one short paragraph explaining what drives performance on this channel",
  "styleRecommendation": "recommended visual style (roblox, sims, stick-figure, or vox) based on performance data"
}`;

  const text = await callLlmText(llm, system, user);
  let parsed: any;
  try {
    parsed = parseJsonObject(text);
  } catch {
    parsed = parseJsonObject(await callLlmText(llm, system, `${user}\n\nReturn only the JSON object.`));
  }

  const bestPostingHourRaw = parsed && parsed.bestPostingHour != null ? Number(parsed.bestPostingHour) : NaN;
  const bestPostingHour = Number.isFinite(bestPostingHourRaw) && bestPostingHourRaw >= 0 && bestPostingHourRaw <= 23
    ? Math.round(bestPostingHourRaw)
    : null;
  const idealDurationRaw = parsed && parsed.idealDurationSec != null ? Number(parsed.idealDurationSec) : NaN;
  const idealDurationSec = Number.isFinite(idealDurationRaw) && idealDurationRaw > 5 && idealDurationRaw <= 900
    ? Math.round(idealDurationRaw)
    : null;

  return {
    channel,
    winningHooks: asStringArray(parsed && parsed.winningHooks, 8),
    avoidPatterns: asStringArray(parsed && parsed.avoidPatterns, 8),
    bestPostingHour,
    idealDurationSec,
    nextTopics: asStringArray(parsed && parsed.nextTopics, 10),
    summary: parsed && parsed.summary ? String(parsed.summary).slice(0, 1200) : null,
    sampleSize: posts.length,
    computedAt: new Date(),
    style,
    styleReason,
  };
}

export async function runGrowthAnalytics(): Promise<GrowthAnalyticsResult> {
  await ensureGrowthSchema();
  const collection = await collectPostMetrics();
  const errors = [...collection.errors];
  const allPosts = await loadLatestPostMetrics();

  const byChannel = new Map<string, PostMetricRow[]>();
  for (const post of allPosts) {
    const list = byChannel.get(post.channel) || [];
    list.push(post);
    byChannel.set(post.channel, list);
  }

  const llm = resolveLlm();
  const insightsGenerated: GrowthAnalyticsResult['insightsGenerated'] = [];
  const channelsSkipped: GrowthAnalyticsResult['channelsSkipped'] = [];

  const channelEntries = Array.from(byChannel.entries());
  for (const entry of channelEntries) {
    const channel = entry[0];
    const posts = entry[1];
    if (posts.length < 3) {
      channelsSkipped.push({ channel, reason: `only ${posts.length} post(s) with metrics (need at least 3)` });
      continue;
    }
    if (!llm) {
      channelsSkipped.push({ channel, reason: 'no LLM API key configured (OPENROUTER_API_KEY, GROQ_API_KEY, or GEMINI_API_KEY)' });
      continue;
    }
    // Read style info from latest critic report for this channel
    const criticStyle = await readLatestCriticReport(channel);
    try {
      const insight = await generateInsightForChannel(
        llm, channel, posts,
        criticStyle ? criticStyle.style : null,
        criticStyle ? criticStyle.styleReason : null
      );
      await saveGrowthInsight(insight);
      insightsGenerated.push({ channel, sampleSize: posts.length, insight });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown error';
      errors.push(`Insight ${channel}: ${message}`);
      channelsSkipped.push({ channel, reason: `insight generation failed: ${message}` });
    }
  }

  return {
    postMetricsRecorded: collection.recorded,
    youtubeFetched: collection.youtubeFetched,
    instagramFetched: collection.instagramFetched,
    insightsGenerated,
    channelsSkipped,
    errors,
  };
}
