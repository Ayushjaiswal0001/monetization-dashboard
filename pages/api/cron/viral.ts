/** Two-hour YouTube trend scan for the dashboard's three channel niches. */

import { NextApiRequest, NextApiResponse } from 'next';
import { saveViralDiscoveries, ViralDiscoverySnapshot } from '../../../lib/postgres';

const TARGETS = [
  {
    id: 'youtube-n5',
    name: 'Natkhat Toons',
    query: 'Hindi animated cartoon story kids',
    language: 'hi',
    region: 'IN'
  },
  {
    id: 'youtube-academicbiohacker',
    name: 'Academic Biohacker',
    query: 'biohacking longevity health science',
    language: 'en',
    region: 'US'
  },
  {
    id: 'youtube-nexusnode012',
    name: 'Nexus Node 012',
    query: 'AI coding programming developer technology',
    language: 'en',
    region: 'US'
  }
] as const;

interface YouTubeSearchResponse {
  items?: Array<{
    id?: { videoId?: string };
  }>;
}

interface YouTubeVideosResponse {
  items?: Array<{
    id: string;
    snippet?: {
      title?: string;
      channelId?: string;
      channelTitle?: string;
      publishedAt?: string;
      thumbnails?: {
        high?: { url?: string };
        medium?: { url?: string };
        default?: { url?: string };
      };
    };
    statistics?: {
      viewCount?: string;
      likeCount?: string;
      commentCount?: string;
    };
  }>;
}

interface Candidate extends Omit<ViralDiscoverySnapshot, 'viralScore'> {
  viralScore?: number;
}

async function youtubeGet<T>(
  endpoint: 'search' | 'videos',
  params: Record<string, string>,
  apiKey: string
): Promise<T> {
  const url = new URL(`https://www.googleapis.com/youtube/v3/${endpoint}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  url.searchParams.set('key', apiKey);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(url.toString(), { signal: controller.signal });
    if (!response.ok) throw new Error('YOUTUBE_REQUEST_FAILED');
    return await response.json() as T;
  } catch {
    // Never return or log the request URL, which contains the API key.
    throw new Error('YOUTUBE_REQUEST_FAILED');
  } finally {
    clearTimeout(timeout);
  }
}

function asCount(value?: string): number | null {
  if (value == null) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

function relativeScore(value: number, baseline: number): number {
  if (baseline <= 0) return 50;
  const ratio = Math.max(value / baseline, 0.125);
  return Math.max(0, Math.min(100, 50 + 20 * Math.log2(ratio)));
}

function scoreCandidates(candidates: Candidate[]): ViralDiscoverySnapshot[] {
  return TARGETS.flatMap(target => {
    const targetCandidates = candidates.filter(item => item.targetChannelId === target.id);
    const velocityBaseline = median(targetCandidates.map(item => item.viewsPerHour));
    const engagementValues = targetCandidates
      .map(item => item.engagementRate)
      .filter((value): value is number => value != null);
    const engagementBaseline = median(engagementValues);

    return targetCandidates.map(item => {
      const velocityScore = relativeScore(item.viewsPerHour, velocityBaseline);
      const engagementScore = item.engagementRate == null
        ? 50
        : relativeScore(item.engagementRate, engagementBaseline);
      return {
        ...item,
        viralScore: Math.round(velocityScore * 0.8 + engagementScore * 0.2)
      };
    });
  });
}

export default async function viralHandler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', ['GET', 'POST']);
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return res.status(500).json({ error: 'Cron authentication is not configured' });
  if (req.headers.authorization !== `Bearer ${cronSecret}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'YouTube data access is not configured' });

  const now = new Date();
  const publishedAfter = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const searchResults = await Promise.allSettled(TARGETS.map(async target => {
    const payload = await youtubeGet<YouTubeSearchResponse>('search', {
      part: 'snippet',
      type: 'video',
      order: 'viewCount',
      maxResults: '10',
      publishedAfter,
      q: target.query,
      relevanceLanguage: target.language,
      regionCode: target.region,
      safeSearch: 'moderate'
    }, apiKey);

    return {
      target,
      videoIds: Array.from(new Set((payload.items ?? [])
        .map(item => item.id?.videoId)
        .filter((id): id is string => Boolean(id))))
    };
  }));

  const successfulSearches = searchResults
    .filter((result): result is PromiseFulfilledResult<{ target: typeof TARGETS[number]; videoIds: string[] }> => result.status === 'fulfilled')
    .map(result => result.value);
  const failedTargets = searchResults.flatMap((result, index) =>
    result.status === 'rejected' ? [TARGETS[index].id] : []
  );

  if (successfulSearches.length === 0) {
    return res.status(502).json({ success: false, error: 'YouTube trend search failed' });
  }

  const targetIdsByVideo = new Map<string, Set<string>>();
  for (const result of successfulSearches) {
    for (const videoId of result.videoIds) {
      const targetIds = targetIdsByVideo.get(videoId) ?? new Set<string>();
      targetIds.add(result.target.id);
      targetIdsByVideo.set(videoId, targetIds);
    }
  }

  let videoItems: NonNullable<YouTubeVideosResponse['items']> = [];
  if (targetIdsByVideo.size > 0) {
    try {
      // Three searches return at most 30 unique videos, below videos.list's 50-ID limit.
      const payload = await youtubeGet<YouTubeVideosResponse>('videos', {
        part: 'snippet,statistics',
        id: Array.from(targetIdsByVideo.keys()).join(',')
      }, apiKey);
      videoItems = payload.items ?? [];
    } catch {
      return res.status(502).json({ success: false, error: 'YouTube video statistics could not be loaded' });
    }
  }

  const videosById = new Map(videoItems.map(video => [video.id, video]));
  const candidates: Candidate[] = [];
  for (const [videoId, targetIds] of Array.from(targetIdsByVideo.entries())) {
    const video = videosById.get(videoId);
    const snippet = video?.snippet;
    const viewCount = asCount(video?.statistics?.viewCount);
    const publishedAt = snippet?.publishedAt ? new Date(snippet.publishedAt) : null;
    if (!video || !snippet?.title || !snippet.channelId || !snippet.channelTitle ||
        viewCount == null || !publishedAt || !Number.isFinite(publishedAt.getTime())) continue;

    const likeCount = asCount(video.statistics?.likeCount);
    const commentCount = asCount(video.statistics?.commentCount);
    const interactionCount = (likeCount ?? 0) + (commentCount ?? 0);
    const engagementRate = likeCount == null && commentCount == null
      ? null
      : viewCount > 0 ? (interactionCount / viewCount) * 100 : 0;
    const ageHours = Math.max((now.getTime() - publishedAt.getTime()) / 3_600_000, 1);
    const thumbnailUrl = snippet.thumbnails?.high?.url ??
      snippet.thumbnails?.medium?.url ?? snippet.thumbnails?.default?.url ?? null;

    for (const targetId of Array.from(targetIds)) {
      const target = TARGETS.find(item => item.id === targetId);
      if (!target) continue;
      candidates.push({
        targetChannelId: target.id,
        targetChannelName: target.name,
        videoId,
        title: snippet.title,
        creatorChannelId: snippet.channelId,
        creatorChannelTitle: snippet.channelTitle,
        publishedAt,
        thumbnailUrl,
        viewCount,
        likeCount,
        commentCount,
        viewsPerHour: viewCount / ageHours,
        engagementRate,
        capturedAt: now
      });
    }
  }

  const discoveries = scoreCandidates(candidates);
  try {
    const saved = await saveViralDiscoveries(discoveries);
    return res.status(200).json({
      success: true,
      timestamp: now.toISOString(),
      saved,
      searchedTargets: successfulSearches.length,
      failedTargets,
      quotaCalls: { searchList: TARGETS.length, videosList: targetIdsByVideo.size > 0 ? 1 : 0 }
    });
  } catch {
    return res.status(500).json({ success: false, error: 'Could not persist YouTube trend data' });
  }
}
