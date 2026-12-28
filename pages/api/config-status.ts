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
    // Instagram
    instagramPublishApiKeySet: Boolean(process.env.INSTAGRAM_PUBLISH_API_KEY),
    instagramTokenSet: Boolean(process.env.INSTAGRAM_ACCESS_TOKEN),
    instagramAccountSet: Boolean(process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID),
    instagramClientIdSet: Boolean(process.env.INSTAGRAM_CLIENT_ID),
    instagramClientSecretSet: Boolean(process.env.INSTAGRAM_CLIENT_SECRET),
    // R2
    r2AccountIdSet: Boolean(process.env.R2_ACCOUNT_ID),
    r2AccessKeySet: Boolean(process.env.R2_ACCESS_KEY_ID),
    r2SecretKeySet: Boolean(process.env.R2_SECRET_ACCESS_KEY),
    r2BucketSet: Boolean(process.env.R2_BUCKET_NAME),
    r2PublicBaseUrlSet: Boolean(process.env.R2_PUBLIC_BASE_URL),
    // YouTube
    youtubeClientSet: Boolean(process.env.YOUTUBE_CLIENT_ID && process.env.YOUTUBE_CLIENT_SECRET),
    youtubeRefreshPrimarySet: Boolean(process.env.YOUTUBE_REFRESH_TOKEN),
    youtubeRefreshNatkhatSet: Boolean(process.env.YOUTUBE_REFRESH_TOKEN_NATKHAAT_TOONS),
    youtubeRefreshBiohackerSet: Boolean(process.env.YOUTUBE_REFRESH_TOKEN_ACADEMIC_BIOHACKER),
    youtubeRefreshNexusSet: Boolean(process.env.YOUTUBE_REFRESH_TOKEN_NEXUSNODE),
    // Core / DB
    cronSecretSet: Boolean(process.env.CRON_SECRET),
    databaseUrlSet: Boolean(process.env.DATABASE_URL),
    vercelUrl: process.env.VERCEL_URL || null,
  });
}
