/**
 * YouTube Viral Detector Agent Endpoint
 * Redirects to main agents API for handling
 */

import { NextApiRequest, NextApiResponse } from 'next';

export default async function ytViralHandler(req: NextApiRequest, res: NextApiResponse) {
  // This redirects to the main agents endpoint with the agentId
  const apiBase = (process.env.NEXT_PUBLIC_API_URL || 'https://monetization-dashboard-rho.vercel.app').replace(/\/+$/, '');
  const apiUrl = `${apiBase}/api/agent-reach/agents`;

  try {
    const response = await fetch(apiUrl, {
      method: req.method,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': req.headers.authorization || ''
      },
      body: req.method !== 'GET' ? JSON.stringify(req.body) : undefined
    });

    const data = await response.json();
    res.status(response.status).json(data);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to reach agent-reach service',
      details: error instanceof Error ? error.message : String(error)
    });
  }
}
