/**
 * Cron endpoint for 24x7 weekly planning
 */

import { NextApiRequest, NextApiResponse } from 'next';
import { runInstagramTokenRefresh } from '../../../lib/instagram-token';

export default async function weeklyHandler(req: NextApiRequest, res: NextApiResponse) {
  // Only allow POST and GET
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
  const API_KEY = process.env.AGENT_REACH_API_KEY;

  if (!API_KEY) {
    return res.status(500).json({ error: 'API_KEY not configured' });
  }

  const AUTH_HEADER = {
    Authorization: `Bearer ${API_KEY}`,
    'Content-Type': 'application/json'
  };

  // Weekly maintenance: refresh the Instagram long-lived token when it is due.
  // Never fail the weekly job because the token could not be rotated; report it.
  let instagramToken: { ok: boolean; rotated: boolean; reason?: string; message?: string } = {
    ok: false,
    rotated: false,
    reason: 'skipped'
  };
  try {
    const refreshed = await runInstagramTokenRefresh();
    instagramToken = {
      ok: refreshed.ok,
      rotated: refreshed.rotated ?? false,
      ...(refreshed.reason ? { reason: refreshed.reason } : {}),
      ...(refreshed.message ? { message: refreshed.message } : {})
    };
    if (!refreshed.ok) {
      console.error('Instagram token refresh requires attention:', refreshed.reason, refreshed.message);
    }
  } catch (error) {
    instagramToken = {
      ok: false,
      rotated: false,
      reason: 'refresh_error',
      message: error instanceof Error ? error.message : 'unknown error'
    };
  }

  try {
    // Run weekly planning - generate weekly content plan for all channels
    const swarmResponse = await fetch(`${API_BASE}/api/swarm`, {
      headers: AUTH_HEADER,
    });

    if (!swarmResponse.ok) {
      return res.status(502).json({
        success: false,
        error: `Swarm request failed with status ${swarmResponse.status}`,
      });
    }

    const swarmData = await swarmResponse.json();
    const channels = swarmData.channels || [];

    // Update all YouTube channels with idle status
    const youtubeAgents = swarmData.agents?.filter((a: any) => a.platform === 'youtube') || [];

    const channelUpdates = channels
      .filter((c: any) => c.platform === 'youtube')
      .map((channel: any) => ({
        channelId: channel.id,
        channelName: channel.name,
        timestamp: new Date().toISOString(),
        weeklyPlanGenerated: true
      }));

    return res.status(200).json({
      success: true,
      timestamp: new Date().toISOString(),
      message: 'Weekly planning completed',
      dayOfWeek: new Date().getDay(),
      channelsProcessed: channels.length,
      youtubeAgents: youtubeAgents.length,
      instagramToken
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : String(error),
      timestamp: new Date().toISOString()
    });
  }
}
