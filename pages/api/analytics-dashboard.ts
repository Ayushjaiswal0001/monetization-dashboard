import { NextApiRequest, NextApiResponse } from 'next';

export default async function analyticsDashboardHandler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const timeframe = typeof req.query.timeframe === 'string' ? req.query.timeframe : 'week';
  if (!['day', 'week', 'month'].includes(timeframe)) {
    return res.status(400).json({ error: 'timeframe must be day, week, or month' });
  }

  const apiBase = (process.env.NEXT_PUBLIC_API_URL || 'https://monetization-dashboard-rho.vercel.app').replace(/\/+$/, '');
  try {
    const response = await fetch(`${apiBase}/api/swarm`);
    if (!response.ok) {
      return res.status(502).json({ error: 'Channel statistics are temporarily unavailable' });
    }

    const swarm = await response.json();
    const channels = (swarm.channels || []).map((channel: any) => ({
      channel: channel.name,
      platform: channel.platform,
      followers: channel.followers,
      views: channel.views,
      videoCount: channel.videoCount,
      growth: null,
      engagement: null,
      revenue: null,
      dataSource: channel.dataSource,
      updatedAt: channel.updatedAt
    }));

    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    return res.status(200).json({
      success: true,
      timeframe,
      overview: [],
      channels,
      availability: {
        currentPublicChannelStats: channels.some((channel: any) => channel.dataSource === 'youtube-data-api'),
        historicalAnalytics: false,
        engagement: false,
        revenue: false
      }
    });
  } catch (error) {
    console.error('Analytics dashboard API error:', error instanceof Error ? error.message : 'unknown error');
    return res.status(502).json({ error: 'Channel statistics are temporarily unavailable' });
  }
}
