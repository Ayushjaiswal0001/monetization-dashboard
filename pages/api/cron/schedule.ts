/**
 * Cron endpoint for 24x7 automation scheduling
 */

import { NextApiRequest, NextApiResponse } from 'next';

export default async function scheduleHandler(req: NextApiRequest, res: NextApiResponse) {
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

  const API_BASE = (process.env.NEXT_PUBLIC_API_URL || 'https://monetization-dashboard-z6ac.vercel.app').replace(/\/+$/, '');
  const API_KEY = process.env.AGENT_REACH_API_KEY;

  if (!API_KEY) {
    return res.status(500).json({ error: 'API_KEY not configured' });
  }

  const AUTH_HEADER = {
    Authorization: `Bearer ${API_KEY}`,
    'Content-Type': 'application/json'
  };

  try {
    // Run auto-scheduler - check all active agents and update their status
    const scheduleResponse = await fetch(`${API_BASE}/api/agent-reach/schedule`, {
      headers: AUTH_HEADER,
    });

    if (!scheduleResponse.ok) {
      return res.status(502).json({
        success: false,
        error: `Schedule request failed with status ${scheduleResponse.status}`,
      });
    }

    const scheduleData = await scheduleResponse.json();

    return res.status(200).json({
      success: true,
      timestamp: new Date().toISOString(),
      message: 'Schedule check completed',
      schedules: scheduleData.count || 0
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : String(error),
      timestamp: new Date().toISOString()
    });
  }
}
