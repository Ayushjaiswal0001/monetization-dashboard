/**
 * Cron endpoint for 24x7 analytics collection
 */

import { NextApiRequest, NextApiResponse } from 'next';
import { savePublicChannelSnapshots } from '../../../lib/postgres';

export default async function analyticsHandler(req: NextApiRequest, res: NextApiResponse) {
  // Only allow GET and POST
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', ['GET', 'POST']);
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Check cron secret
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return res.status(500).json({ error: 'CRON_SECRET not configured' });
  }

  if (req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const API_BASE = (process.env.NEXT_PUBLIC_API_URL || 'https://monetization-dashboard-rho.vercel.app').replace(/\/+$/, '');

  try {
    const swarmResponse = await fetch(`${API_BASE}/api/swarm`, { cache: 'no-store' });

    if (!swarmResponse.ok) {
      return res.status(502).json({
        success: false,
        error: 'Could not collect current public channel statistics',
      });
    }

    const swarmData = await swarmResponse.json();
    const channels = Array.isArray(swarmData.channels) ? swarmData.channels : [];
    const recorded = await savePublicChannelSnapshots(channels);

    return res.status(200).json({
      success: true,
      timestamp: new Date().toISOString(),
      channelsRecorded: recorded,
      collection: 'youtube-public-channel-snapshots'
    });
  } catch (error) {
    console.error('Analytics collection failed:', error instanceof Error ? error.message : 'unknown error');
    return res.status(500).json({
      success: false,
      error: 'Analytics collection or database persistence failed'
    });
  }
}
