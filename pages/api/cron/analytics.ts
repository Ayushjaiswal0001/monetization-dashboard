/**
 * Cron endpoint for 24x7 analytics collection.
 *
 * 1. Saves public channel snapshots (followers/views) from /api/swarm.
 * 2. Fetches live per-post metrics for posted schedule items from YouTube Data
 *    API v3 and Instagram Graph API, stores them in `post_metrics`, and asks
 *    the LLM to produce `growth_insights` once a channel has >= 3 posts.
 */

import { NextApiRequest, NextApiResponse } from 'next';
import { savePublicChannelSnapshots } from '../../../lib/postgres';
import { GrowthAnalyticsResult, runGrowthAnalytics } from '../../../lib/growth-agent';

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
  const warnings: string[] = [];

  // 1) Public channel snapshots (existing behaviour, non-fatal if swarm is down).
  let channelsRecorded = 0;
  let snapshotError: string | null = null;
  try {
    const swarmResponse = await fetch(`${API_BASE}/api/swarm`, { cache: 'no-store' });
    if (!swarmResponse.ok) {
      snapshotError = 'Could not collect current public channel statistics';
    } else {
      const swarmData = await swarmResponse.json();
      const channels = Array.isArray(swarmData.channels) ? swarmData.channels : [];
      channelsRecorded = await savePublicChannelSnapshots(channels);
    }
  } catch (error) {
    snapshotError = error instanceof Error ? error.message : 'unknown error';
  }
  if (snapshotError) warnings.push(`Channel snapshots: ${snapshotError}`);

  // 2) Post metrics + growth insights.
  let growth: GrowthAnalyticsResult | null = null;
  try {
    growth = await runGrowthAnalytics();
    warnings.push(...growth.errors);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown error';
    console.error('Growth analytics failed:', message);
    if (!snapshotError) {
      return res.status(500).json({
        success: false,
        error: 'Analytics collection or database persistence failed',
      });
    }
    return res.status(500).json({
      success: false,
      error: 'Analytics collection or database persistence failed',
      warnings,
    });
  }

  return res.status(200).json({
    success: true,
    timestamp: new Date().toISOString(),
    channelsRecorded,
    collection: 'youtube-public-channel-snapshots+post-metrics',
    postMetricsRecorded: growth.postMetricsRecorded,
    youtubeFetched: growth.youtubeFetched,
    instagramFetched: growth.instagramFetched,
    insightsGenerated: growth.insightsGenerated.map((entry) => ({
      channel: entry.channel,
      sampleSize: entry.sampleSize,
      winningHooks: entry.insight.winningHooks,
      avoidPatterns: entry.insight.avoidPatterns,
      bestPostingHour: entry.insight.bestPostingHour,
      idealDurationSec: entry.insight.idealDurationSec,
      nextTopics: entry.insight.nextTopics,
      summary: entry.insight.summary,
      style: entry.insight.style,
      styleReason: entry.insight.styleReason,
    })),
    channelsSkipped: growth.channelsSkipped,
    warnings,
  });
}
