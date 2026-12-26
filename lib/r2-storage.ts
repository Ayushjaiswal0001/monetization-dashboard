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
import { createHash, createHmac } from 'node:crypto';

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
 * Upload an in-memory buffer to Cloudflare R2.
 * Used by API routes (for example multipart uploads) that do not have a file path.
 */
export async function uploadBufferToR2(
  buffer: Buffer,
  key: string,
  options: {
    contentType?: string;
    config?: R2Config;
    client?: S3Client;
  } = {}
): Promise<{ url: string; key: string }> {
  const config = options.config || getR2Config();

  if (isPlaceholderConfig(config)) {
    console.log(`[R2 DRY-RUN] Skipping actual upload for ${key} (placeholder credentials detected)`);
    const mockUrl = `${config.publicBaseUrl.replace(/\/$/, '')}/${key}`;
    return { url: mockUrl, key };
  }

  const client = options.client || createR2Client(config);

  await client.send(new PutObjectCommand({
    Bucket: config.bucketName,
    Key: key,
    Body: buffer,
    ContentType: options.contentType || 'video/mp4',
  }));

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

function sha256Hex(data: string): string {
  return createHash('sha256').update(data, 'utf8').digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data, 'utf8').digest();
}

/**
 * Generates an AWS SigV4 presigned GET URL for an R2 object so external
 * fetchers (e.g. Meta Graph API) can read objects even when r2.dev is 401.
 */
export function resolvePublicR2MediaUrl(mediaUrl: string | null, expiresInSeconds = 3600): string | null {
  if (!mediaUrl) return mediaUrl;
  let parsed: URL;
  try {
    parsed = new URL(mediaUrl);
  } catch {
    return mediaUrl;
  }

  // Already presigned
  if (parsed.searchParams.has('X-Amz-Signature')) {
    return mediaUrl;
  }

  const config = getR2Config();
  if (isPlaceholderConfig(config)) {
    return mediaUrl;
  }

  const publicBaseHost = (() => {
    try {
      return new URL(config.publicBaseUrl).hostname;
    } catch {
      return '';
    }
  })();

  const isR2Url =
    parsed.hostname.endsWith('.r2.dev') ||
    parsed.hostname.endsWith('.r2.cloudflarestorage.com') ||
    (publicBaseHost !== '' && parsed.hostname === publicBaseHost);

  if (!isR2Url) {
    return mediaUrl;
  }

  let key = parsed.pathname.replace(/^\/+/, '');
  if (parsed.hostname.endsWith('.r2.cloudflarestorage.com') && key.startsWith(`${config.bucketName}/`)) {
    key = key.slice(config.bucketName.length + 1);
  }
  if (!key) return mediaUrl;

  const host = `${config.accountId}.r2.cloudflarestorage.com`;
  const encodedKey = key.split('/').map(seg => encodeURIComponent(seg)).join('/');
  const canonicalUri = `/${encodeURIComponent(config.bucketName)}/${encodedKey}`;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;

  const params = new URLSearchParams({
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${config.accessKeyId}/${credentialScope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(expiresInSeconds),
    'X-Amz-SignedHeaders': 'host',
  });
  params.sort();

  const canonicalQuerystring = params.toString().replace(/\+/g, '%20');
  const canonicalRequest = [
    'GET',
    canonicalUri,
    canonicalQuerystring,
    `host:${host}\n`,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${config.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, 'auto');
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  return `https://${host}${canonicalUri}?${canonicalQuerystring}&X-Amz-Signature=${signature}`;
}
