import type { NextApiRequest, NextApiResponse } from 'next';

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.authorization;
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  return res.status(200).json({
    instagramPublishApiKeySet: Boolean(process.env.INSTAGRAM_PUBLISH_API_KEY),
    instagramTokenSet: Boolean(process.env.INSTAGRAM_ACCESS_TOKEN),
    instagramAccountSet: Boolean(process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID),
    r2BucketSet: Boolean(process.env.R2_BUCKET_NAME),
    r2PublicBaseUrlSet: Boolean(process.env.R2_PUBLIC_BASE_URL),
    cronSecretSet: Boolean(process.env.CRON_SECRET),
    youtubeClientSet: Boolean(process.env.YOUTUBE_CLIENT_ID && process.env.YOUTUBE_CLIENT_SECRET),
    vercelUrl: process.env.VERCEL_URL || null,
  });
}
