import { NextApiRequest, NextApiResponse } from 'next';
import { getPublicChannelGrowth, getViewsTimeSeries } from '../../lib/postgres';

export default async function analyticsDashboardHandler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const apiBase = (process.env.NEXT_PUBLIC_API_URL || 'https://monetization-dashboard-rho.vercel.app').replace(/\/+$/, '');
  try {
    const response = await fetch(`${apiBase}/api/swarm`, { cache: 'no-store' });
    if (!response.ok) {
      return res.status(502).json({ error: 'Current channel statistics are temporarily unavailable' });
    }

    const swarm = await response.json();
    const liveChannels = Array.isArray(swarm.channels) ? swarm.channels : [];
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const growthSince = new Date(Date.now() - 24 * 60 * 60 * 1000);

    let growthByChannel = new Map<string, number>();
    let overview: Array<{ timestamp: string; platform: string; views: number }> = [];
    let persistenceAvailable = false;
    try {
      [growthByChannel, overview] = await Promise.all([
        getPublicChannelGrowth(growthSince),
        getViewsTimeSeries(since)
      ]);
      persistenceAvailable = true;
    } catch {
      // Current public totals remain useful even if historical storage is unavailable.
      console.error('Analytics history database is unavailable');
    }

    const channels = liveChannels.map((channel: any) => ({
      channel: channel.name,
      platform: channel.platform,
      followers: channel.followers,
      views: channel.views,
      videoCount: channel.videoCount,
      mediaCount: channel.mediaCount,
      growth: growthByChannel.get(channel.id) ?? null,
      engagement: null,
      revenue: null,
      dataSource: channel.dataSource,
      updatedAt: channel.updatedAt
    }));

    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    return res.status(200).json({
      success: true,
      timeframe: 'week',
      overview,
      channels,
      availability: {
        currentPublicChannelStats: channels.some((channel: any) => ['youtube-data-api', 'instagram-graph-api'].includes(channel.dataSource)),
        historicalAnalytics: overview.length > 0,
        subscriberGrowth: channels.some((channel: any) => channel.growth !== null),
        engagement: false,
        revenue: false,
        persistenceAvailable
      }
    });
  } catch {
    console.error('Analytics dashboard could not load current channel statistics');
    return res.status(502).json({ error: 'Channel statistics are temporarily unavailable' });
  }
}
