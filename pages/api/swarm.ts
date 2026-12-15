/**
 * Swarm Dashboard API
 * Returns real-time data about agents, channels, and metrics
 */

import { NextApiRequest, NextApiResponse } from 'next';

interface SwarmState {
  agents: Agent[];
  channels: Channel[];
  metrics: Metrics;
}

interface Agent {
  id: string;
  name: string;
  type: string;
  status: 'online' | 'offline' | 'running' | 'working' | 'idle' | 'stopped' | 'paused';
  channel: string;
  platform: string;
  description?: string;
  tasks: number;
  successRate: number;
  lastActivity?: string;
  metrics?: {
    retention: number;
    hookScore: number;
    quality: number;
    viralMultiplier: number;
  };
}

interface Channel {
  id: string;
  name: string;
  platform: string;
  url: string;
  followers: number | null;
  growth: number | null;
  revenue: number | null;
  views: number | null;
  videoCount: number | null;
  lastAudit: string | null;
  contentQuality: number | null;
  dataSource: 'youtube-data-api' | 'instagram-graph-api' | 'unavailable';
  mediaCount: number | null;
  updatedAt: string | null;
}

interface Metrics {
  totalTasks: number | null;
  completedTasks: number | null;
  successRate: number | null;
  avgResponseTime: number | null;
  hnswSearchLatency: number | null;
  memoryUsage: number | null;
  cpuUsage: number | null;
  rufloVersion?: string;
  swarmTopology?: string;
}

// Fallback data for when real agents aren't running
const FALLBACK_AGENT_DATA: Agent[] = [
  { id: 'yt-plan', name: 'YouTube Planner', type: 'planner', status: 'online', channel: 'NatkhatToons-n5', platform: 'youtube', description: 'Content planning and scheduling', tasks: 3, successRate: 0.92 },
  { id: 'yt-script', name: 'YouTube Script Writer', type: 'script', status: 'working', channel: 'NatkhatToons-n5', platform: 'youtube', description: 'Script writing with viral hooks', tasks: 0, successRate: 0.89 },
  { id: 'yt-viral', name: 'YouTube Viral Detector', type: 'viral', status: 'online', channel: 'NatkhatToons-n5', platform: 'youtube', description: 'Viral content identification', tasks: 0, successRate: 0.91 },
  { id: 'yt-shorts', name: 'YouTube Shorts Generator', type: 'shorts', status: 'working', channel: 'NatkhatToons-n5', platform: 'youtube', description: 'Shorts content generation', tasks: 0, successRate: 0.86 },
  { id: 'yt-audit', name: 'YouTube Channel Auditor', type: 'audit', status: 'online', channel: 'NatkhatToons-n5', platform: 'youtube', description: 'Channel performance audit', tasks: 4, successRate: 0.89 },
  { id: 'yt-package', name: 'YouTube Thumbnail Designer', type: 'package', status: 'working', channel: 'NatkhatToons-n5', platform: 'youtube', description: 'Title/thumbnail optimization', tasks: 0, successRate: 0.88 },
  { id: 'ig-audit', name: 'Instagram Channel Auditor', type: 'audit', status: 'running', channel: 'clipnest7876', platform: 'instagram', description: 'Instagram performance audit', tasks: 2, successRate: 0.91 },
  { id: 'ig-reel', name: 'Instagram Reel Writer', type: 'reel', status: 'working', channel: 'clipnest7876', platform: 'instagram', description: 'Reel script generation', tasks: 1, successRate: 0.87 },
  { id: 'ig-caption', name: 'Instagram Caption Writer', type: 'caption', status: 'working', channel: 'clipnest7876', platform: 'instagram', description: 'Caption creation', tasks: 2, successRate: 0.92 },
  { id: 'cross-video', name: 'Cross-Platform Video Generator', type: 'video', status: 'running', channel: 'both', platform: 'cross', description: 'Narrated faceless video generation', tasks: 1, successRate: 0.94 },
  { id: 'yt-plan-biology', name: 'Biohacker Content Planner', type: 'planner', status: 'online', channel: 'academicbiohacker', platform: 'youtube', description: 'Scientific content planning and research-based scheduling', tasks: 0, successRate: 0.75 },
  { id: 'yt-script-biology', name: 'Biohacker Script Writer', type: 'script', status: 'idle', channel: 'academicbiohacker', platform: 'youtube', description: 'Research-based script writing with scientific accuracy', tasks: 0, successRate: 0.85 },
  { id: 'nexus-plan', name: 'Nexus Node Content Planner', type: 'planner', status: 'online', channel: 'nexusnode012', platform: 'youtube', description: 'Tech content planning and development-focused scheduling', tasks: 0, successRate: 0.78 },
  { id: 'nexus-script', name: 'Nexus Node Script Writer', type: 'script', status: 'online', channel: 'nexusnode012', platform: 'youtube', description: 'Development and tech tutorial script writing', tasks: 0, successRate: 0.82 },
  { id: 'nexus-viral', name: 'Nexus Viral Detector', type: 'viral', status: 'online', channel: 'nexusnode012', platform: 'youtube', description: 'Tech trend and viral content identification', tasks: 0, successRate: 0.77 },
  { id: 'nexus-shorts', name: 'Nexus Shorts Generator', type: 'shorts', status: 'working', channel: 'nexusnode012', platform: 'youtube', description: 'Short-form tech content generation for YouTube Shorts', tasks: 0, successRate: 0.80 }
];

const CHANNELS: Channel[] = [
  { id: 'youtube-n5', name: 'NatkhatToons-n5', platform: 'youtube', url: 'https://www.youtube.com/@NatkhatToons-n5', followers: null, growth: null, revenue: null, views: null, videoCount: null, mediaCount: null, lastAudit: null, contentQuality: null, dataSource: 'unavailable', updatedAt: null },
  { id: 'instagram-clipnest', name: 'clipnest7876', platform: 'instagram', url: 'https://www.instagram.com/clipnest7876', followers: null, growth: null, revenue: null, views: null, videoCount: null, mediaCount: null, lastAudit: null, contentQuality: null, dataSource: 'unavailable', updatedAt: null },
  { id: 'youtube-academicbiohacker', name: 'Academic Biohacker', platform: 'youtube', url: 'https://www.youtube.com/@academicbiohacker', followers: null, growth: null, revenue: null, views: null, videoCount: null, mediaCount: null, lastAudit: null, contentQuality: null, dataSource: 'unavailable', updatedAt: null },
  { id: 'youtube-nexusnode012', name: 'Nexus Node 012', platform: 'youtube', url: 'https://www.youtube.com/@nexusnode012', followers: null, growth: null, revenue: null, views: null, videoCount: null, mediaCount: null, lastAudit: null, contentQuality: null, dataSource: 'unavailable', updatedAt: null }
];

const FALLBACK_METRICS: Metrics = {
  totalTasks: null,
  completedTasks: null,
  successRate: null,
  avgResponseTime: null,
  hnswSearchLatency: null,
  memoryUsage: null,
  cpuUsage: null
};

const YOUTUBE_CHANNELS = [
  { id: 'UC4OCY0qDwQqFnSCZw12sKxA', channelId: 'youtube-n5' },
  { id: 'UCr8jSmLa_o2BwNh8HuyZHAQ', channelId: 'youtube-academicbiohacker' },
  { id: 'UCx9O8VivWkiEylDjs5_Zzag', channelId: 'youtube-nexusnode012' }
];

interface YouTubeChannelResponse {
  items?: Array<{
    id: string;
    snippet?: { title?: string };
    statistics?: {
      subscriberCount?: string;
      hiddenSubscriberCount?: boolean;
      viewCount?: string;
      videoCount?: string;
    };
  }>;
}

async function loadPublicYouTubeStats(channels: Channel[]): Promise<Channel[]> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) return channels;

  const ids = YOUTUBE_CHANNELS.map(channel => channel.id).join(',');
  try {
    const response = await fetch(
      `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=${ids}&key=${encodeURIComponent(apiKey)}`
    );
    if (!response.ok) return channels;

    const payload: YouTubeChannelResponse = await response.json();
    const fetchedAt = new Date().toISOString();
    const statsByChannelId = new Map(YOUTUBE_CHANNELS.map(item => [item.id, item.channelId]));

    return channels.map((channel): Channel => {
      if (channel.platform !== 'youtube') return channel;
      const item = payload.items?.find(result => statsByChannelId.get(result.id) === channel.id);
      if (!item?.statistics) return channel;

      const stats = item.statistics;
      return {
        ...channel,
        name: item.snippet?.title || channel.name,
        followers: stats.hiddenSubscriberCount || stats.subscriberCount == null ? null : Number(stats.subscriberCount),
        views: Number(stats.viewCount ?? 0),
        videoCount: Number(stats.videoCount ?? 0),
        mediaCount: null,
        dataSource: 'youtube-data-api',
        updatedAt: fetchedAt
      };
    });
  } catch (error) {
    console.error('Unable to load public YouTube channel statistics:', error instanceof Error ? error.message : 'unknown error');
    return channels;
  }
}

interface InstagramProfileResponse {
  username?: string;
  followers?: number | null;
  mediaCount?: number | null;
  updatedAt?: string;
}

async function loadPublicInstagramStats(channels: Channel[]): Promise<Channel[]> {
  const apiBase = (process.env.NEXT_PUBLIC_API_URL || 'https://monetization-dashboard-rho.vercel.app').replace(/\/+$/, '');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);

  try {
    const response = await fetch(`${apiBase}/api/instagram-stats`, {
      cache: 'no-store',
      signal: controller.signal
    });
    if (!response.ok) return channels;

    const profile: InstagramProfileResponse = await response.json();
    return channels.map(channel => channel.id === 'instagram-clipnest' ? {
      ...channel,
      name: profile.username || channel.name,
      url: profile.username ? `https://www.instagram.com/${encodeURIComponent(profile.username)}` : channel.url,
      followers: profile.followers ?? null,
      mediaCount: profile.mediaCount ?? null,
      dataSource: 'instagram-graph-api',
      updatedAt: profile.updatedAt || new Date().toISOString()
    } : channel);
  } catch {
    return channels;
  } finally {
    clearTimeout(timeout);
  }
}

export default async function swarmHandler(req: NextApiRequest, res: NextApiResponse) {
  // This endpoint only exposes public channel and agent summary data. All
  // operations that mutate agents remain behind the authenticated API routes.
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Public channel counts are safe to cache; the API key stays on the server.
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');

  const [youtubeChannels, instagramChannels] = await Promise.all([
    loadPublicYouTubeStats(CHANNELS),
    loadPublicInstagramStats(CHANNELS)
  ]);
  const instagramChannel = instagramChannels.find(channel => channel.id === 'instagram-clipnest');
  const channels = youtubeChannels.map(channel =>
    channel.id === 'instagram-clipnest' && instagramChannel ? instagramChannel : channel
  );

  const swarmState: SwarmState = {
    // These are configured agent definitions. No live agent runtime is connected here.
    agents: FALLBACK_AGENT_DATA.map(agent => ({ ...agent, status: 'offline' as const, tasks: 0, successRate: 0 })),
    channels,
    metrics: FALLBACK_METRICS
  };

  return res.status(200).json(swarmState);
}
