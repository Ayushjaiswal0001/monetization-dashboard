import { NextApiRequest, NextApiResponse } from 'next';
import { authorizeCronRequest } from '../../../utils/cron-auth';
import { runInstagramTokenRefresh } from '../../../lib/instagram-token';

/**
 * Refreshes the Instagram long-lived token when it is due (within 10 days of
 * expiry or never refreshed). Safe to call from any scheduler; with ?force=1
 * a refresh is attempted even when the token is healthy.
 */
export default async function refreshInstagramTokenHandler(req: NextApiRequest, res: NextApiResponse) {
  if (!authorizeCronRequest(req, res)) return;

  const force = req.query.force === '1' || req.query.force === 'true';
  try {
    const result = await runInstagramTokenRefresh({ force });
    return res.status(result.ok ? 200 : 502).json({
      success: result.ok,
      timestamp: new Date().toISOString(),
      rotated: result.rotated ?? false,
      expiresInSeconds: result.expiresInSeconds,
      reason: result.reason,
      message: result.message
    });
  } catch (error) {
    console.error('Instagram token refresh failed:', error instanceof Error ? error.message : 'unknown error');
    return res.status(500).json({
      success: false,
      error: 'Instagram token refresh failed'
    });
  }
}
