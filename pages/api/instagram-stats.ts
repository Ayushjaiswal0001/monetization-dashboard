import { NextApiRequest, NextApiResponse } from 'next';
import { getActiveInstagramAccessToken } from '../../lib/instagram-token';

interface InstagramProfile {
  id: string;
  username?: string;
  followers_count?: number;
  media_count?: number;
}

interface InstagramGraphError {
  error?: {
    code?: number;
    type?: string;
  };
}

export default async function instagramStatsHandler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const accessToken = await getActiveInstagramAccessToken();
  const accountId = process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID;
  if (!accessToken || !accountId) {
    return res.status(503).json({
      error: 'Instagram account credentials are not configured',
      dataSource: 'unavailable'
    });
  }

  const apiHost = process.env.INSTAGRAM_GRAPH_API_HOST || 'graph.facebook.com';
  if (!['graph.facebook.com', 'graph.instagram.com'].includes(apiHost)) {
    return res.status(500).json({ error: 'Invalid Instagram Graph API host configuration' });
  }

  const apiVersion = process.env.INSTAGRAM_GRAPH_API_VERSION || 'v27.0';
  if (!/^v\d+\.\d+$/.test(apiVersion)) {
    return res.status(500).json({ error: 'Invalid Instagram Graph API version configuration' });
  }

  const endpoint = new URL(
    `/${apiVersion}/${encodeURIComponent(accountId)}`,
    `https://${apiHost}`
  );
  endpoint.searchParams.set('fields', 'id,username,followers_count,media_count');
  endpoint.searchParams.set('access_token', accessToken);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);

  try {
    const response = await fetch(endpoint, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal
    });
    const payload = await response.json() as InstagramProfile & InstagramGraphError;

    if (!response.ok || payload.error) {
      console.warn('Instagram profile request was rejected', {
        httpStatus: response.status,
        graphErrorCode: payload.error?.code ?? null
      });
      const permissionError = payload.error?.code === 190 || payload.error?.code === 200;
      return res.status(502).json({
        error: permissionError
          ? 'Instagram access token is expired or lacks profile-read permissions'
          : 'Instagram stats are temporarily unavailable',
        dataSource: 'unavailable'
      });
    }

    if (!payload.id || !payload.username) {
      return res.status(502).json({
        error: 'Instagram returned an incomplete profile response',
        dataSource: 'unavailable'
      });
    }

    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    return res.status(200).json({
      id: payload.id,
      username: payload.username,
      followers: Number.isFinite(payload.followers_count) ? payload.followers_count : null,
      mediaCount: Number.isFinite(payload.media_count) ? payload.media_count : null,
      dataSource: 'instagram-graph-api',
      updatedAt: new Date().toISOString()
    });
  } catch {
    return res.status(502).json({
      error: 'Instagram stats are temporarily unavailable',
      dataSource: 'unavailable'
    });
  } finally {
    clearTimeout(timeout);
  }
}
