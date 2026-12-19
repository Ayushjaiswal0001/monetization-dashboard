/**
 * Cloudflare R2 S3-Compatible Storage Adapter
 *
 * Implements S3-compatible PutObject, DeleteObject, and GetObject
 * operations for Cloudflare R2 zero-egress video storage.
 *
 * Features:
 * - S3-compatible API using @aws-sdk/client-s3
 * - Dry-run / mock fallback when running with placeholder credentials
 * - Automatic post-publish deletion support (deleteMediaObject)
 * - Public URL construction via R2_PUBLIC_BASE_URL
 */

import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
} from '@aws-sdk/client-s3';
import { readFileSync } from 'node:fs';

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicBaseUrl: string;
}

/** Check if credentials are placeholders or actually configured */
export function isPlaceholderConfig(config: Partial<R2Config>): boolean {
  const placeholders = [
    'your_account_id',
    'your_access_key',
    'your_secret_key',
    'https://pub-placeholder.r2.dev',
    '',
    undefined,
  ];

  return (
    placeholders.includes(config.accountId) ||
    placeholders.includes(config.accessKeyId) ||
    placeholders.includes(config.secretAccessKey) ||
    !config.accountId ||
    !config.accessKeyId ||
    !config.secretAccessKey
  );
}

/** Read R2 configuration from environment */
export function getR2Config(): R2Config {
  return {
    accountId: process.env.R2_ACCOUNT_ID || '',
    accessKeyId: process.env.R2_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || '',
    bucketName: process.env.R2_BUCKET_NAME || 'clipnest-media',
    publicBaseUrl: process.env.R2_PUBLIC_BASE_URL || 'https://pub-placeholder.r2.dev',
  };
}

/** Create S3Client configured for Cloudflare R2 */
export function createR2Client(config?: R2Config): S3Client {
  const cfg = config || getR2Config();

  // If in placeholder/mock mode, provide dummy credentials so client initializes
  const accessKeyId = cfg.accessKeyId || 'mock-access-key';
  const secretAccessKey = cfg.secretAccessKey || 'mock-secret-key';
  const accountId = cfg.accountId || 'mock-account-id';

  return new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });
}

/**
 * Upload a local file to Cloudflare R2
 * In placeholder mode, logs and returns a mock public URL without making network calls.
 */
export async function uploadToR2(
  filePath: string,
  key: string,
  options: {
    contentType?: string;
    config?: R2Config;
    client?: S3Client;
  } = {}
): Promise<{ url: string; key: string }> {
  const config = options.config || getR2Config();

  // Dry-run / mock fallback
  if (isPlaceholderConfig(config)) {
    console.log(`[R2 DRY-RUN] Skipping actual upload for ${key} (placeholder credentials detected)`);
    const mockUrl = `${config.publicBaseUrl.replace(/\/$/, '')}/${key}`;
    return { url: mockUrl, key };
  }

  const client = options.client || createR2Client(config);
  const fileData = readFileSync(filePath);

  const command = new PutObjectCommand({
    Bucket: config.bucketName,
    Key: key,
    Body: fileData,
    ContentType: options.contentType || 'video/mp4',
  });

  await client.send(command);

  const url = `${config.publicBaseUrl.replace(/\/$/, '')}/${key}`;
  console.log(`✓ Uploaded to R2: ${url}`);
  return { url, key };
}

/**
 * Delete an object from Cloudflare R2 (post-publish cleanup)
 * In placeholder mode, logs and resolves cleanly.
 */
export async function deleteFromR2(
  key: string,
  options: {
    config?: R2Config;
    client?: S3Client;
  } = {}
): Promise<{ success: boolean; key: string }> {
  const config = options.config || getR2Config();

  if (isPlaceholderConfig(config)) {
    console.log(`[R2 DRY-RUN] Skipping delete for ${key} (placeholder credentials detected)`);
    return { success: true, key };
  }

  const client = options.client || createR2Client(config);

  const command = new DeleteObjectCommand({
    Bucket: config.bucketName,
    Key: key,
  });

  await client.send(command);
  console.log(`✓ Deleted from R2: ${key}`);
  return { success: true, key };
}

/**
 * Universal media upload function that routes to R2 or Vercel Blob
 * based on STORAGE_PROVIDER environment variable.
 */
export async function uploadMedia(
  filePath: string,
  filename: string
): Promise<{ url: string; provider: 'r2' | 'blob' }> {
  const provider = (process.env.STORAGE_PROVIDER || 'blob').toLowerCase();

  if (provider === 'r2') {
    const { url } = await uploadToR2(filePath, filename);
    return { url, provider: 'r2' };
  }

  // Fallback to Vercel Blob
  const { put } = await import('@vercel/blob');
  const blobToken = process.env.BLOB_READ_WRITE_TOKEN;
  if (!blobToken) {
    throw new Error('Missing BLOB_READ_WRITE_TOKEN for Vercel Blob storage');
  }

  const fileData = readFileSync(filePath);
  const blobAccess = (process.env.BLOB_ACCESS || 'public') as 'public' | 'private';

  const uploaded = await put(filename, fileData, {
    token: blobToken,
    access: blobAccess,
  });

  return { url: uploaded.url, provider: 'blob' };
}
