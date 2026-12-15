import { NextApiRequest, NextApiResponse } from 'next';
import { getRecentViralDiscoveries } from '../../lib/postgres';

const TARGET_CHANNELS = new Set([
  'youtube-n5',
  'youtube-academicbiohacker',
  'youtube-nexusnode012'
]);

function boundedInteger(value: string | string[] | undefined, fallback: number, max: number): number {
  const parsed = Number(Array.isArray(value) ? value[0] : value);
  return Number.isFinite(parsed) ? Math.min(max, Math.max(1, Math.floor(parsed))) : fallback;
}

export default async function viralDiscoveriesHandler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const targetChannelId = Array.isArray(req.query.targetChannelId)
    ? req.query.targetChannelId[0]
    : req.query.targetChannelId;
  if (targetChannelId && !TARGET_CHANNELS.has(targetChannelId)) {
    return res.status(400).json({ error: 'Unknown target channel' });
  }

  const days = boundedInteger(req.query.days, 7, 30);
  const limit = boundedInteger(req.query.limit, 30, 100);
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  res.setHeader('Cache-Control', 'no-store');

  try {
    const discoveries = await getRecentViralDiscoveries({ since, targetChannelId, limit });
    return res.status(200).json({
      success: true,
      generatedAt: new Date().toISOString(),
      count: discoveries.length,
      discoveries: discoveries.map(item => ({
        ...item,
        videoUrl: `https://www.youtube.com/watch?v=${encodeURIComponent(item.videoId)}`
      }))
    });
  } catch {
    return res.status(503).json({ error: 'Viral discovery data is temporarily unavailable' });
  }
}
