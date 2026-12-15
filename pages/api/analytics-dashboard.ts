/**
 * Analytics Dashboard API
 * Provides analytics data for the dashboard pages
 */

import { NextApiRequest, NextApiResponse } from 'next';

const PLATFORM_DATA = {
  youtube: '#ef4444',
  instagram: '#ec4899',
  tiktok: '#181717',
  cross: '#3b82f6'
};

interface WeeklyData {
  platform: string;
  views: number;
  engagement: number;
  reach: number;
  posts: number;
}

interface ChannelData {
  channel: string;
  platform: string;
  followers: number;
  growth: number;
  engagement: number;
  views: number;
  revenue: number;
}

export default async function analyticsDashboardHandler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const authHeader = req.headers.authorization;
    const apiKey = process.env.AGENT_REACH_API_KEY;

    // Allow in dev mode
    if (apiKey && authHeader !== `Bearer ${apiKey}`) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { method } = req;

    switch (method) {
      case 'GET':
        return handleGet(req, res);
      default:
        res.setHeader('Allow', ['GET']);
        return res.status(405).json({ error: 'Method Not Allowed' });
    }
  } catch (error) {
    console.error('Analytics dashboard API error:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      details: error instanceof Error ? error.message : String(error)
    });
  }
}

async function handleGet(req: NextApiRequest, res: NextApiResponse) {
  const { timeframe = 'week', type = 'overview' } = req.query;

  // Generate mock data based on timeframe
  const dayMultipliers = {
    day: 1,
    week: 1,
    month: 4
  };

  const multiplier = dayMultipliers[timeframe as keyof typeof dayMultipliers] || 1;

  if (type === 'overview') {
    // Weekly overview data
    const overviewData: WeeklyData[] = [
      {
        platform: 'youtube',
        views: Math.floor(15000 * multiplier * (0.8 + Math.random() * 0.4)),
        engagement: Math.floor(3500 * multiplier),
        reach: Math.floor(50000 * multiplier),
        posts: Math.floor(7 * multiplier)
      },
      {
        platform: 'instagram',
        views: Math.floor(8000 * multiplier * (0.7 + Math.random() * 0.3)),
        engagement: Math.floor(4200 * multiplier),
        reach: Math.floor(25000 * multiplier),
        posts: Math.floor(5 * multiplier * (timeframe === 'day' ? 1 : 2))
      },
      {
        platform: 'tiktok',
        views: Math.floor(12000 * multiplier * (0.6 + Math.random() * 0.4)),
        engagement: Math.floor(6800 * multiplier),
        reach: Math.floor(35000 * multiplier),
        posts: Math.floor(3 * multiplier * (timeframe === 'day' ? 1 : 2))
      }
    ];

    const channelData: ChannelData[] = [
      {
        channel: 'NatkhatToons-n5',
        platform: 'youtube',
        followers: 8500,
        growth: 12.5,
        engagement: 3500,
        views: 15000,
        revenue: 2500
      },
      {
        channel: 'clipnest7876',
        platform: 'instagram',
        followers: 3200,
        growth: -15.0,
        engagement: 4200,
        views: 8000,
        revenue: 0
      },
      {
        channel: 'Academic Biohacker',
        platform: 'youtube',
        followers: 1200,
        growth: 5.0,
        engagement: 890,
        views: 2400,
        revenue: 0
      },
      {
        channel: 'Nexus Node 012',
        platform: 'youtube',
        followers: 5600,
        growth: 0,
        engagement: 1100,
        views: 3800,
        revenue: 0
      }
    ];

    return res.status(200).json({
      success: true,
      timeframe,
      overview: overviewData,
      channels: channelData
    });
  }

  // Empty response for other types
  return res.status(200).json({ success: true, data: [] });
}